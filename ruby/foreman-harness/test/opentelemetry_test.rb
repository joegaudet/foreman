# frozen_string_literal: true

require_relative "test_helper"
require "opentelemetry/sdk"
require "rack/mock"

# The spans with the real OpenTelemetry API and SDK (ADR 0065, ADR 0134): an exporter in
# memory gets the server span of a request and the agent, model and tool spans of a turn.
class OpenTelemetryTest < Minitest::Test
  H = Foreman::Harness

  class Provider
    def initialize = @calls = 0

    def chat(_request, _cancel)
      @calls += 1
      parts = @calls == 1 ? [{ "type" => "tool-use", "id" => "u1", "name" => "echo", "arguments" => {} }] : []
      { "parts" => parts, "stopReason" => "end_turn",
        "usage" => { "inputTokens" => 7, "outputTokens" => 3, "cacheReadTokens" => 0, "cacheWriteTokens" => 0 } }
    end
  end

  def setup
    @exporter = OpenTelemetry::SDK::Trace::Export::InMemorySpanExporter.new
    provider = OpenTelemetry::SDK::Trace::TracerProvider.new
    provider.add_span_processor(OpenTelemetry::SDK::Trace::Export::SimpleSpanProcessor.new(@exporter))
    @tracer = tracer = provider.tracer("foreman-harness")
    resources = H::Resources.new
    runtime = H::Runtime.new(resources: resources, provider_for: ->(*) { Provider.new }, tracer: tracer,
                             tools: { "echo" => ->(_) { "ok" } }, spawn: ->(&work) { work.call })
    @app = H::Api.new(resources: resources, authenticate: ->(_) { { "id" => "u1" } }, runtime: runtime, tracer: tracer)
    @resources = resources
  end

  def post(path, body)
    env = { "CONTENT_TYPE" => "application/vnd.api+json", "HTTP_AUTHORIZATION" => "Bearer t", input: JSON.generate(body) }
    JSON.parse(Rack::MockRequest.new(Rack::URLMap.new("/foreman" => @app)).request("POST", path, env).body)
  end

  def test_a_turn_makes_the_server_agent_model_and_tool_spans
    tool = @resources.insert("tool", { "attributes" => { "name" => "echo", "approval" => "auto" } })
    agent = @resources.insert("agent", { "attributes" => { "name" => "helper", "kind" => "loop", "model" => "m1" },
                                         "relationships" => { "tools" => { "data" => [{ "type" => "tool", "id" => tool["id"] }] } } })
    session = @resources.insert("session", { "attributes" => { "mode" => "strict" } })
    post("/foreman/turns", { "data" => { "type" => "turn", "attributes" => { "author" => "agent", "authorId" => agent["id"] },
                                         "relationships" => { "session" => { "data" => { "type" => "session", "id" => session["id"] } } } } })
    spans = @exporter.finished_spans.to_h { |span| [span.name, span] }
    assert_equal ["chat m1", "execute_tool echo", "invoke_agent helper", "POST /foreman/turns"].sort, spans.keys.sort
    assert_equal :server, spans["POST /foreman/turns"].kind
    assert_equal 201, spans["POST /foreman/turns"].attributes["http.response.status_code"]
    assert_equal :client, spans["chat m1"].kind
    assert_equal 7, spans["chat m1"].attributes["gen_ai.usage.input_tokens"]
    assert_equal "done", spans["invoke_agent helper"].attributes["foreman.turn.state"]
    assert_equal "echo", spans["execute_tool echo"].attributes["gen_ai.tool.name"]
    agent_span = spans["invoke_agent helper"]
    assert_equal agent_span.span_id, spans["chat m1"].parent_span_id
    assert_equal agent_span.span_id, spans["execute_tool echo"].parent_span_id
  end

  # The trace context of a request and of its turn (ADR 0198).

  TRACE_ID = "0af7651916cd43dd8448eb211c80319c"
  BROWSER_SPAN_ID = "b7ad6b7169203331"
  TRACEPARENT = "00-#{TRACE_ID}-#{BROWSER_SPAN_ID}-01".freeze

  def with_w3c_propagation
    before = OpenTelemetry.propagation
    OpenTelemetry.propagation = OpenTelemetry::Trace::Propagation::TraceContext.text_map_propagator
    yield
  ensure
    OpenTelemetry.propagation = before
  end

  # An app whose runtime runs each turn in a new thread, and the runtime.
  def threaded_app(tracer: @tracer)
    runtime = H::Runtime.new(resources: @resources, provider_for: ->(*) { Provider.new }, tracer: tracer,
                             tools: { "echo" => ->(_) { "ok" } })
    [H::Api.new(resources: @resources, authenticate: ->(_) { { "id" => "u1" } }, runtime: runtime, tracer: tracer),
     runtime]
  end

  def start_turn(app, names)
    agents = names.map do |name|
      @resources.insert("agent", { "attributes" => { "name" => name, "kind" => "loop", "model" => "m1" } })
    end
    session = @resources.insert("session", { "attributes" => { "mode" => "strict" } })
    body = { "data" => { "type" => "turn", "attributes" => { "author" => "agent", "authorId" => agents[0]["id"] },
                         "relationships" => {
                           "session" => { "data" => { "type" => "session", "id" => session["id"] } },
                           "agents" => { "data" => agents.map { |agent| { "type" => "agent", "id" => agent["id"] } } }
                         } } }
    env = { "CONTENT_TYPE" => "application/vnd.api+json", "HTTP_AUTHORIZATION" => "Bearer t",
            "HTTP_TRACEPARENT" => TRACEPARENT, input: JSON.generate(body) }
    Rack::MockRequest.new(Rack::URLMap.new("/foreman" => app)).request("POST", "/foreman/turns", env)
  end

  def spans_by_name = @exporter.finished_spans.to_h { |span| [span.name, span] }

  def test_the_server_span_is_a_child_of_the_span_in_the_traceparent_header
    with_w3c_propagation do
      env = { "HTTP_AUTHORIZATION" => "Bearer t", "HTTP_TRACEPARENT" => TRACEPARENT }
      Rack::MockRequest.new(Rack::URLMap.new("/foreman" => @app)).request("GET", "/foreman/tools", env)
    end
    span = spans_by_name["GET /foreman/tools"]
    assert_equal TRACE_ID, span.hex_trace_id
    assert_equal BROWSER_SPAN_ID, span.hex_parent_span_id
  end

  def test_a_request_with_no_propagator_starts_a_new_trace
    env = { "HTTP_AUTHORIZATION" => "Bearer t", "HTTP_TRACEPARENT" => TRACEPARENT }
    response = Rack::MockRequest.new(Rack::URLMap.new("/foreman" => @app)).request("GET", "/foreman/tools", env)
    assert_equal 200, response.status
    span = spans_by_name["GET /foreman/tools"]
    refute_equal TRACE_ID, span.hex_trace_id
    assert_equal OpenTelemetry::Trace::INVALID_SPAN_ID, span.parent_span_id
  end

  def test_the_span_of_the_host_stays_the_parent_of_the_server_span
    with_w3c_propagation do
      @tracer.in_span("host request") do
        env = { "HTTP_AUTHORIZATION" => "Bearer t", "HTTP_TRACEPARENT" => TRACEPARENT }
        Rack::MockRequest.new(Rack::URLMap.new("/foreman" => @app)).request("GET", "/foreman/tools", env)
      end
    end
    assert_equal spans_by_name["host request"].span_id, spans_by_name["GET /foreman/tools"].parent_span_id
  end

  def test_a_turn_in_a_new_thread_is_a_child_of_the_span_of_its_request
    app, runtime = threaded_app
    with_w3c_propagation { start_turn(app, ["helper"]) }
    runtime.wait
    spans = spans_by_name
    request = spans["POST /foreman/turns"]
    invoke = spans["invoke_agent helper"]
    assert_equal BROWSER_SPAN_ID, request.hex_parent_span_id
    assert_equal request.span_id, invoke.parent_span_id
    assert_equal TRACE_ID, invoke.hex_trace_id
    assert_equal invoke.span_id, spans["chat m1"].parent_span_id
    assert_nil invoke.links
  end

  def test_the_turn_of_the_next_agent_is_a_new_trace_with_a_link_to_the_request
    app, runtime = threaded_app
    with_w3c_propagation { start_turn(app, %w[first second]) }
    runtime.wait
    spans = spans_by_name
    request = spans["POST /foreman/turns"]
    assert_equal request.span_id, spans["invoke_agent first"].parent_span_id
    second = spans["invoke_agent second"]
    assert_equal OpenTelemetry::Trace::INVALID_SPAN_ID, second.parent_span_id
    refute_equal TRACE_ID, second.hex_trace_id
    assert_equal [request.span_id], second.links.map { |link| link.span_context.span_id }
    assert_equal [request.trace_id], second.links.map { |link| link.span_context.trace_id }
  end

  def test_a_turn_with_no_tracer_runs_with_a_traceparent_header
    app, runtime = threaded_app(tracer: nil)
    response = with_w3c_propagation { start_turn(app, ["helper"]) }
    runtime.wait
    assert_equal 201, response.status
    assert_equal "done", @resources.find("turn", JSON.parse(response.body)["data"]["id"])["attributes"]["state"]
    assert_empty @exporter.finished_spans
  end
end
