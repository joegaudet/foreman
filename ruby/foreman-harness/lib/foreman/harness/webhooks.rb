# frozen_string_literal: true

require "json"
require "net/http"
require "openssl"
require "uri"

module Foreman
  module Harness
    class WebhookError < StandardError; end

    # Signed webhook calls (ADR 0009, ADR 0029): for the tools with `execution: webhook` and for
    # the hooks. A call is a POST of JSON with `Foreman-Signature: t=<unix>,v1=<hex HMAC-SHA256
    # of "<t>.<body>">`. Against SSRF, the client calls only a host on the allow list (a name, or
    # `*.` and a domain), only `https:` unless `allow_http`, never a URL with a user name or a
    # password, and never follows a redirect. An answer must be 2xx JSON of 1 MiB or less. The
    # rules of @foreman-ts/server.
    class Webhooks
      SIGNATURE_HEADER = "foreman-signature"
      MAX_RESPONSE_BYTES = 1024 * 1024

      # The default transport: `call(url, headers, body)` gives [status, body text]. Net::HTTP
      # does not follow redirects. It stops reading after `limit` + 1 bytes.
      def self.http(timeout: 10, limit: MAX_RESPONSE_BYTES)
        lambda do |url, headers, body|
          uri = URI(url)
          Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: timeout,
                                              read_timeout: timeout) do |http|
            request = Net::HTTP::Post.new(uri, headers)
            request.body = body
            text = +""
            http.request(request) do |response|
              response.read_body do |chunk|
                text << chunk
                break if text.bytesize > limit
              end
              return [response.code.to_i, text]
            end
          end
        rescue StandardError => e
          raise WebhookError, "The webhook call failed: #{e.message}"
        end
      end

      def self.sign(secret, timestamp, body)
        "t=#{timestamp},v1=#{OpenSSL::HMAC.hexdigest('SHA256', secret, "#{timestamp}.#{body}")}"
      end

      # True when `header` is a signature of `body` with `secret`, made no more than `tolerance`
      # seconds from `now`. A receiver of a webhook uses it.
      def self.verify(secret, header, body, now: Time.now.to_i, tolerance: 300)
        match = /\At=(\d+),v1=(\h{64})\z/.match(header.to_s)
        return false if match.nil? || (now - match[1].to_i).abs > tolerance

        OpenSSL.fixed_length_secure_compare(sign(secret, match[1].to_i, body), header)
      end

      def self.allowed_host?(host, allow)
        name = host.to_s.downcase
        allow.any? do |entry|
          rule = entry.downcase
          rule.start_with?("*.") ? name.end_with?(rule[1..]) : name == rule
        end
      end

      # `secret` is the HMAC secret (the host can give `vault.resolve("vault:webhook-secret")`).
      def initialize(allow:, secret:, allow_http: false, transport: nil, clock: -> { Time.now.to_i },
                     max_response_bytes: MAX_RESPONSE_BYTES)
        @allow = allow
        @secret = secret
        @allow_http = allow_http
        @limit = max_response_bytes
        @transport = transport || self.class.http(limit: max_response_bytes)
        @clock = clock
      end

      # Sends a signed POST with the JSON `body`, and gives the JSON answer.
      def call(url, body)
        uri = check(url)
        text = JSON.generate(body)
        headers = { "content-type" => "application/json", "accept" => "application/json",
                    SIGNATURE_HEADER => self.class.sign(@secret, @clock.call, text) }
        status, answer = @transport.call(uri.to_s, headers, text)
        raise WebhookError, "The webhook answered with the status #{status}." unless (200..299).cover?(status)
        raise WebhookError, "The webhook answer is too large: more than #{@limit} bytes." if answer.bytesize > @limit

        JSON.parse(answer)
      rescue JSON::ParserError
        raise WebhookError, "The webhook answer is not JSON."
      end

      private

      def check(url)
        uri = URI.parse(url)
        unless uri.scheme == "https" || (@allow_http && uri.scheme == "http")
          raise WebhookError, "A webhook URL must use https."
        end
        raise WebhookError, "A webhook URL must not hold a user name or a password." if uri.userinfo
        unless self.class.allowed_host?(uri.host, @allow)
          raise WebhookError, "The host #{uri.host} is not on the webhook allow list."
        end

        uri
      rescue URI::InvalidURIError
        raise WebhookError, "The webhook URL is not valid: #{url}"
      end
    end

    # The hooks of the registry (ADR 0029): each enabled hook that names a session event (its
    # type, `notification.<kind>`, or `*`) gets `{ hook, event }` as a signed POST. `attach`
    # listens to the events of a Bridge. Errors go to `on_error`.
    class Hooks
      def self.matches?(pattern, event)
        pattern == "*" || pattern == event["type"] ||
          (event["type"] == "notification" && pattern == "notification.#{event['kind']}")
      end

      def initialize(resources:, webhooks:, spawn: ->(&work) { Thread.new(&work) }, on_error: nil)
        @resources = resources
        @webhooks = webhooks
        @spawn = spawn
        @on_error = on_error
        @lock = Mutex.new
        @hooks = nil
        # shortcut: the cache is per process; a hook that another process changes shows here only
        # after a change in this process. Upgrade to a shared notice (as the broker) when needed.
        resources.on_change { |change| clear if change[:type] == "hook" }
      end

      def attach(bridge) = bridge.on_event { |event| dispatch(event) }

      def dispatch(event)
        hooks = cached.select do |hook|
          hook["attributes"]["enabled"] && self.class.matches?(hook["attributes"]["event"], event)
        end
        return if hooks.empty?

        @spawn.call do
          hooks.each do |hook|
            @webhooks.call(hook["attributes"]["url"], { "hook" => hook["attributes"]["name"], "event" => event })
          rescue StandardError => e
            @on_error&.call(e)
          end
        end
      end

      private

      # The hook records, listed once and again only after a hook changes (not for each token).
      def cached = @lock.synchronize { @hooks ||= @resources.list("hook") }

      def clear = @lock.synchronize { @hooks = nil }
    end
  end
end
