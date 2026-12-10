# frozen_string_literal: true

require_relative "test_helper"
require "rack/mock"

# The OpenTelemetry spans of the HTTP API and of the run_turn hook (ADR 0065).
class TelemetryTest < Minitest::Test
  H = Foreman::Harness
  MEDIA = "application/vnd.api+json"

  FakeSpan = Struct.new(:name, :kind, :attributes, :parent, :exceptions, :ended) do
    def set_attribute(key, value) = attributes[key] = value
    def record_exception(error) = exceptions << error
  end

  # A tracer with the shape of the OpenTelemetry API: in_span(name, attributes:, kind:).
  class FakeTracer
    attr_reader :spans

    def initialize
      @spans = []
      @open = []
    end

    def in_span(name, attributes: nil, kind: nil)
      span = FakeSpan.new(name, kind, (attributes || {}).dup, @open.last&.name, [], false)
      @spans << span
      @open << span
      yield span
    rescue StandardError => e
      span.record_exception(e)
      raise
    ensure
      @open.pop
      span.ended = true
    end

    def named(name) = @spans.find { |span| span.name == name } || raise("no span #{name}")
  end

  def setup
    @tracer = FakeTracer.new
    @resources = H::Resources.new
    @run_turn = ->(_turn, _session_id) {}
    @api = api
  end

  def api(authenticate: ->(token) { token == "conformance" ? { "id" => "u1" } : nil })
    H::Api.new(resources: @resources, authenticate: authenticate,
               run_turn: ->(turn, session_id) { @run_turn.call(turn, session_id) }, tracer: @tracer)
  end

  def request(method, path, body: nil, token: "conformance", app: @api)
    env = { "HTTP_ACCEPT" => MEDIA }
    env["HTTP_AUTHORIZATION"] = "Bearer #{token}" if token
    env["CONTENT_TYPE"] = MEDIA unless body.nil?
    env[:input] = JSON.generate(body) unless body.nil?
    response = Rack::MockRequest.new(Rack::URLMap.new("/foreman" => app)).request(method, path, env)
    [response.status, response.body.empty? ? nil : JSON.parse(response.body)]
  end

  def create(type, attributes, relationships = nil)
    data = { "type" => type, "attributes" => attributes }
    data["relationships"] = relationships if relationships
    request("POST", "/foreman/#{H::Resources.plural(type)}", body: { "data" => data })
  end

  def agent_turn
    agent = create("agent", { "name" => "Helper", "kind" => "loop", "model" => "claude-opus-5-5" })[1]["data"]
    session = create("session", { "mode" => "strict" })[1]["data"]
    status, json = create("turn", { "author" => "agent", "authorId" => agent["id"] },
                          { "session" => { "data" => { "type" => "session", "id" => session["id"] } } })
    [status, agent, session, json && json["data"]]
  end

  def test_a_server_span_for_each_request
    request("GET", "/foreman/sessions/nope")
    request("GET", "/foreman/tools", token: nil)
    show = @tracer.named("GET /foreman/sessions/{id}")
    assert_equal :server, show.kind
    assert show.ended
    assert_equal({ "http.request.method" => "GET", "http.route" => "/foreman/sessions/{id}",
                   "url.path" => "/foreman/sessions/nope", "foreman.resource.type" => "session",
                   "http.response.status_code" => 404 }, show.attributes)
    assert_equal 401, @tracer.named("GET /foreman/tools").attributes["http.response.status_code"]
  end

  def test_an_error_type_for_an_answer_of_500
    request("GET", "/foreman/tools", app: api(authenticate: ->(_token) { raise "No users." }))
    span = @tracer.named("GET /foreman/tools")
    assert_equal 500, span.attributes["http.response.status_code"]
    assert_equal "500", span.attributes["error.type"]
  end

  def test_an_invoke_agent_span_for_the_run_turn_hook
    @run_turn = ->(turn, _session_id) { @resources.patch("turn", turn["id"], { "state" => "streaming" }) }
    status, agent, session, turn = agent_turn
    assert_equal 201, status
    span = @tracer.named("invoke_agent Helper")
    assert_equal :internal, span.kind
    assert_equal "POST /foreman/turns", span.parent
    assert_equal({ "gen_ai.operation.name" => "invoke_agent", "gen_ai.agent.name" => "Helper",
                   "gen_ai.agent.id" => agent["id"], "gen_ai.conversation.id" => session["id"],
                   "gen_ai.request.model" => "claude-opus-5-5", "foreman.turn.id" => turn["id"],
                   "foreman.turn.state" => "streaming" }, span.attributes)
  end

  def test_the_span_of_a_run_turn_hook_that_fails
    @run_turn = ->(_turn, _session_id) { raise ArgumentError, "No runner." }
    status, = agent_turn
    assert_equal 500, status
    span = @tracer.named("invoke_agent Helper")
    assert_equal "ArgumentError", span.attributes["error.type"]
    assert_equal ["No runner."], span.exceptions.map(&:message)
    assert span.ended
  end

  def test_no_tracer_makes_no_span
    plain = H::Api.new(resources: @resources, authenticate: ->(_token) { { "id" => "u1" } })
    status, = request("GET", "/foreman/tools", app: plain)
    assert_equal 200, status
  end
end
