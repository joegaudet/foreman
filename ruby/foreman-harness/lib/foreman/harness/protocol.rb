# frozen_string_literal: true

module Foreman
  module Harness
    # The constants of the protocol, the version negotiation and the error documents. The same
    # rules as @foreman-ts/protocol (version.ts, errors.ts).
    module Protocol
      PROTOCOL_VERSION = 1
      SUPPORTED_VERSIONS = [PROTOCOL_VERSION].freeze
      MEDIA_TYPE = "application/vnd.api+json"
      VERSION_HEADER = "Foreman-Version"
      API_BASE = "/foreman"

      # Each error code, with its HTTP status.
      ERROR_CODES = {
        "bad-request" => 400,
        "unauthenticated" => 401,
        "forbidden" => 403,
        "not-found" => 404,
        "conflict" => 409,
        "session-busy" => 409,
        "unsupported-media-type" => 415,
        "unsupported-version" => 400,
        "invalid" => 422,
        "rate-limited" => 429,
        "budget-exceeded" => 429
      }.freeze

      TITLES = {
        "bad-request" => "Bad request",
        "unauthenticated" => "Unauthenticated",
        "forbidden" => "Forbidden",
        "not-found" => "Not found",
        "conflict" => "Conflict",
        "session-busy" => "Session busy",
        "unsupported-media-type" => "Unsupported media type",
        "unsupported-version" => "Unsupported version",
        "invalid" => "Invalid",
        "rate-limited" => "Rate limited",
        "budget-exceeded" => "Budget exceeded"
      }.freeze

      module_function

      # The highest version in both lists, or nil when the lists have no version in common.
      def negotiate_version(client, server = SUPPORTED_VERSIONS)
        (client & server).max
      end

      # The versions of a Foreman-Version header. With no header, the current version. Nil when
      # the header is not a list of whole numbers, 1 or more.
      def parse_version_header(header)
        return [PROTOCOL_VERSION] if header.nil?

        parts = header.split(",", -1).map(&:strip)
        return nil unless parts.all? { |part| part.match?(/\A[1-9]\d{0,5}\z/) }

        parts.map(&:to_i)
      end

      # A JSON:API error document with one error of `code`.
      def error_document(code, detail = nil, source = nil)
        error = { "status" => ERROR_CODES.fetch(code).to_s, "code" => code, "title" => TITLES.fetch(code) }
        error["detail"] = detail unless detail.nil?
        error["source"] = source unless source.nil?
        { "errors" => [error] }
      end
    end
  end
end
