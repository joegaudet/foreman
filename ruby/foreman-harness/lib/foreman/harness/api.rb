# frozen_string_literal: true

require "json"
require "rack"

module Foreman
  module Harness
    # The HTTP API of docs/protocol.md as a Rack app. Mount it at /foreman. Each request goes
    # through these steps, in order: the version, the token, the rate limit, the media type, and
    # the `authorize` hook (ADR 0027). The same rules as the Node server.
    #
    #   api = Foreman::Harness::Api.new(
    #     resources: Foreman::Harness::Resources.new(store: my_store),
    #     authenticate: ->(token) { User.find_by_token(token) },   # the principal, or nil
    #     authorize: ->(principal, action, resource) { true }      # action: list read create update delete
    #   )
    class Api
      NO_RUNNER = "This server has no agent runner."

      # Hooks:
      # - `authenticate(token)` gives the principal of a bearer token, or nil to refuse it.
      # - `authorize(principal, action, resource)` gives true to allow the request. The resource
      #   is { "type" => type } or { "type" => type, "id" => id }.
      # - `run_turn(turn, session_id)` starts an agent turn. Without it, an agent turn fails.
      # - `on_answer(approval, approved)` gets each answer of an approval.
      # - `on_error(error)` gets each error that the API does not send to the client.
      # `bridge` (a Bridge) gets the machine event of an agent turn that fails. `tracer` is an
      # OpenTelemetry tracer (see Telemetry): each request gets a server span, and each run of
      # `run_turn` gets an `invoke_agent` span.
      def initialize(resources:, authenticate:, authorize: ->(*) { true }, rate_limiter: RateLimiter.new,
                     run_turn: nil, on_answer: nil, on_error: nil, bridge: nil, tracer: nil)
        @resources = resources
        @authenticate = authenticate
        @authorize = authorize
        @limiter = rate_limiter
        @run_turn = run_turn
        @on_answer = on_answer
        @on_error = on_error
        @bridge = bridge
        @tracer = tracer
      end

      def call(env)
        path = env["PATH_INFO"].to_s
        method = env["REQUEST_METHOD"]
        route, type = route_of(path)
        attributes = { "http.request.method" => method, "http.route" => route,
                       "url.path" => "#{Protocol::API_BASE}#{path}" }
        attributes["foreman.resource.type"] = type if type
        Telemetry.span(@tracer, "#{method} #{route}", :server, attributes) do |span|
          answer_request(env, method, path).tap { |response| Telemetry.end_http(span, response[0]) }
        end
      end

      private

      def answer_request(env, method, path)
        if path == "/version" && method == "GET"
          return answer(200, { "versions" => Protocol::SUPPORTED_VERSIONS }, "application/json; charset=utf-8")
        end

        handle(env, method, path)
      rescue ResourceError => e
        problem(e.code, e.message, e.pointer && { "pointer" => e.pointer })
      rescue StandardError => e
        @on_error&.call(e)
        answer(500, { "errors" => [{ "status" => "500", "title" => "Internal error" }] })
      end

      # The route of a path below /foreman (/foreman/sessions/{id}) and its resource type.
      def route_of(path)
        return ["#{Protocol::API_BASE}#{path}", nil] if path == "/version"

        segments = path.split("/", -1).drop(1)
        type = Resources.type_of_plural(segments[0].to_s)
        return ["#{Protocol::API_BASE}/*", nil] if type.nil? || segments.length > 2

        item = segments.length == 2 && !segments[1].empty?
        ["#{Protocol::API_BASE}/#{segments[0]}#{item ? '/{id}' : ''}", type]
      end

      def handle(env, method, path)
        versions = Protocol.parse_version_header(env["HTTP_FOREMAN_VERSION"])
        header = { "header" => Protocol::VERSION_HEADER }
        return problem("bad-request", "#{Protocol::VERSION_HEADER} must be a list of versions.", header) if versions.nil?

        version = Protocol.negotiate_version(versions)
        unless version
          return problem("unsupported-version",
                         "This server supports the versions #{Protocol::SUPPORTED_VERSIONS.join(', ')}.", header)
        end

        token = bearer(env["HTTP_AUTHORIZATION"])
        principal = token && @authenticate.call(token)
        unless principal
          detail = token.nil? ? "The request has no bearer token." : "The server refuses the token."
          return problem("unauthenticated", detail, nil, "www-authenticate" => "Bearer")
        end

        segments = path.split("/", -1).drop(1)
        type = Resources.type_of_plural(segments[0].to_s)
        write = !%w[GET HEAD].include?(method)
        scope = write && type && Resources.registry_kind?(type) ? :registry_write : :request
        decision = @limiter.check(principal, scope)
        unless decision[:ok]
          return problem("rate-limited", "Too many requests.", nil, "retry-after" => decision[:retry_after].to_s)
        end

        if %w[POST PATCH].include?(method) && env["CONTENT_TYPE"].to_s.strip != Protocol::MEDIA_TYPE
          return problem("unsupported-media-type", "The body must be #{Protocol::MEDIA_TYPE}.",
                         { "header" => "Content-Type" })
        end

        status, headers, body = route(env, method, path, segments, type, principal)
        [status, headers.merge("foreman-version" => version.to_s), body]
      end

      def route(env, method, path, segments, type, principal)
        id = segments.length == 2 && !segments[1].empty? ? Rack::Utils.unescape_path(segments[1]) : nil
        case [type && (segments.length == 1 ? :collection : id && :item), method]
        in [:collection, "GET"] then list(env, type, principal)
        in [:collection, "POST"] then create(env, type, principal)
        in [:item, "GET"] then show(type, id, principal)
        in [:item, "PATCH"] then update(env, type, id, principal)
        in [:item, "DELETE"] then destroy(type, id, principal)
        else problem("not-found", "No route for #{method} #{Protocol::API_BASE}#{path}.")
        end
      end

      def allowed?(principal, action, type, id = nil)
        resource = { "type" => type }
        resource["id"] = id unless id.nil?
        @authorize.call(principal, action, resource) ? true : false
      end

      def forbidden = problem("forbidden", "The authorize hook refuses the request.")

      def list(env, type, principal)
        return forbidden unless allowed?(principal, "list", type)

        filter = Rack::Utils.parse_query(env["QUERY_STRING"].to_s).each_with_object({}) do |(key, value), out|
          match = /\Afilter\[([\w-]+)\]\z/.match(key)
          out[match[1]] = Array(value).last if match
        end
        answer(200, { "data" => @resources.list(type, filter).map { |record| present(record) } })
      end

      def create(env, type, principal)
        return forbidden unless allowed?(principal, "create", type)

        body = read_body(env)
        return problem("bad-request", "The body is not JSON.") if body == :invalid

        record = create_record(type, body, principal)
        answer(201, { "data" => present(record) }, Protocol::MEDIA_TYPE,
               "location" => Resources.path(type, record["id"]))
      end

      def show(type, id, principal)
        return forbidden unless allowed?(principal, "read", type, id)

        answer(200, { "data" => present(@resources.find(type, id)) })
      end

      def update(env, type, id, principal)
        return forbidden unless allowed?(principal, "update", type, id)

        body = read_body(env)
        return problem("bad-request", "The body is not JSON.") if body == :invalid

        answer(200, { "data" => present(update_record(type, id, body)) })
      end

      def destroy(type, id, principal)
        return forbidden unless allowed?(principal, "delete", type, id)

        deleted = type == "session" ? delete_session(id) : @resources.delete(type, id)
        return problem("not-found", "No #{type} has the id #{id}.") unless deleted

        [204, {}, []]
      end

      # The rules of each type (ADR 0027).
      def create_record(type, body, principal)
        case type
        when "turn" then create_turn(body, principal)
        when "message" then create_message(body, principal)
        when "tool-call", "approval"
          raise ResourceError.new("invalid", "Only the server makes a #{type}.", "/data/type")
        else @resources.create(type, body)
        end
      end

      def update_record(type, id, body)
        case type
        when "turn" then raise ResourceError.new("invalid", "A turn does not change.", "/data/attributes")
        when "message"
          raise ResourceError.new("invalid", "A message does not change. Edit makes a new turn.", "/data/attributes")
        when "tool-call" then raise ResourceError.new("invalid", "Only the server makes a tool-call.", "/data/type")
        when "approval" then answer_approval(id, body)
        else @resources.update(type, id, body)
        end
      end

      def create_turn(body, principal)
        session_id = related_id(body, "session")
        raise ResourceError.new("invalid", "A turn needs a session.", "/data/relationships/session") if session_id.nil?

        attributes = attributes_of(body)
        if attributes["author"] == "user" && attributes["authorId"] != Principal.id(principal)
          raise ResourceError.new("invalid", "The authorId of a user turn is the id of the user.",
                                  "/data/attributes/authorId")
        end
        if attributes["author"] == "agent" && attributes["authorId"].is_a?(String) &&
           @resources.get("agent", attributes["authorId"]).nil?
          raise ResourceError.new("invalid", "No agent has the id #{attributes['authorId']}.", "/data/attributes/authorId")
        end

        turn = @resources.create("turn", body)
        return @resources.patch("turn", turn["id"], { "state" => "done" }) if turn["attributes"]["author"] == "user"
        return start_turn(turn, session_id) if @run_turn

        @bridge&.emit(session_id, { "type" => "machine", "machine" => "turn", "id" => turn["id"], "event" => "fail",
                                    "args" => [NO_RUNNER] })
        @resources.patch("turn", turn["id"], { "state" => "error" })
      end

      # Calls the run_turn hook in an `invoke_agent` span. The span ends when the hook returns, so
      # a hook that runs the turn in the background ends the span early.
      def start_turn(turn, session_id)
        agent_id = turn["attributes"]["authorId"]
        agent = @resources.get("agent", agent_id)
        name = agent ? agent["attributes"]["name"] : agent_id
        model = agent && agent["attributes"]["model"]
        attributes = { Telemetry::OPERATION_NAME => Telemetry::INVOKE_AGENT, Telemetry::AGENT_NAME => name,
                       Telemetry::AGENT_ID => agent_id, Telemetry::CONVERSATION_ID => session_id }
        attributes[Telemetry::REQUEST_MODEL] = model unless model.nil?
        attributes[Telemetry::TURN_ID] = turn["id"]
        Telemetry.span(@tracer, "#{Telemetry::INVOKE_AGENT} #{name}", :internal, attributes) do |span|
          @run_turn.call(turn, session_id)
          @resources.find("turn", turn["id"]).tap do |found|
            span.set_attribute(Telemetry::TURN_STATE, found["attributes"]["state"])
          end
        end
      end

      def create_message(body, principal)
        turn_id = related_id(body, "turn")
        raise ResourceError.new("invalid", "A message needs a turn.", "/data/relationships/turn") if turn_id.nil?

        turn = @resources.get("turn", turn_id)
        unless turn && turn["attributes"]["author"] == "user" && turn["attributes"]["authorId"] == Principal.id(principal)
          raise ResourceError.new("invalid", "A client adds a message only to its own user turn.",
                                  "/data/relationships/turn")
        end
        unless attributes_of(body)["role"] == "user"
          raise ResourceError.new("invalid", "A client adds only user messages.", "/data/attributes/role")
        end

        @resources.create("message", body)
      end

      def answer_approval(id, body)
        approval = @resources.find("approval", id)
        data = Schema.check_write("approval", body)
        raise ResourceError.new("conflict", "The id must be #{id}.", "/data/id") if data.key?("id") && data["id"] != id
        unless approval["attributes"]["state"] == "pending"
          raise ResourceError.new("invalid", "The approval has an answer.", "/data/attributes/answer")
        end

        answer = (data["attributes"] || {})["answer"]
        answered = @resources.patch("approval", id, { "answer" => answer, "state" => "answered" })
        @on_answer&.call(answered, [true, "approve", "approved"].include?(answer))
        answered
      end

      # Deletes a session with its turns, messages, tool calls and approvals.
      def delete_session(id)
        return false if @resources.get("session", id).nil?

        @resources.list("turn", { "session" => id }).each do |turn|
          %w[message tool-call approval].each do |type|
            @resources.list(type, { "turn" => turn["id"] }).each { |record| @resources.delete(type, record["id"]) }
          end
          @resources.delete("turn", turn["id"])
        end
        @resources.delete("session", id)
      end

      def attributes_of(body)
        data = body.is_a?(Hash) ? body["data"] : nil
        data.is_a?(Hash) && data["attributes"].is_a?(Hash) ? data["attributes"] : {}
      end

      # The id of a to-one relationship of a JSON:API body, or nil.
      def related_id(body, name)
        data = body.is_a?(Hash) ? body["data"] : nil
        relationship = data.is_a?(Hash) && data["relationships"].is_a?(Hash) ? data["relationships"][name] : nil
        identifier = relationship.is_a?(Hash) ? relationship["data"] : nil
        identifier.is_a?(Hash) && identifier["id"].is_a?(String) ? identifier["id"] : nil
      end

      def present(record) = record.merge("links" => { "self" => Resources.path(record["type"], record["id"]) })

      def read_body(env)
        input = env["rack.input"]
        JSON.parse(input ? input.read.to_s : "")
      rescue JSON::ParserError
        :invalid
      end

      def bearer(header)
        match = /\ABearer\s+(\S+)\s*\z/i.match(header.to_s)
        match && match[1]
      end

      def answer(status, body, type = Protocol::MEDIA_TYPE, headers = {})
        [status, { "content-type" => type }.merge(headers), [JSON.generate(body)]]
      end

      def problem(code, detail = nil, source = nil, headers = {})
        answer(Protocol::ERROR_CODES.fetch(code), Protocol.error_document(code, detail, source), Protocol::MEDIA_TYPE, headers)
      end
    end
  end
end
