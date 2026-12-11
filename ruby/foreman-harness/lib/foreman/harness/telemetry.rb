# frozen_string_literal: true

module Foreman
  module Harness
    # OpenTelemetry spans with no gem (ADR 0065). The host gives a tracer with the shape of the
    # OpenTelemetry API: `in_span(name, attributes:, kind:) { |span| ... }`, and spans with
    # `set_attribute`. `OpenTelemetry.tracer_provider.tracer("foreman-harness")` is one. With no
    # tracer, the API makes no span. The names follow the GenAI and HTTP semantic conventions, as
    # in the Node server.
    #
    # The trace context (ADR 0198) needs the `opentelemetry-api` gem in the host. With the gem,
    # the span of a request is a child of the span in the W3C `traceparent` header, and the span
    # of the turn that the request starts is a child of the span of the request, also in a new
    # thread. With no gem, these methods do nothing.
    module Telemetry
      OPERATION_NAME = "gen_ai.operation.name"
      AGENT_ID = "gen_ai.agent.id"
      AGENT_NAME = "gen_ai.agent.name"
      CONVERSATION_ID = "gen_ai.conversation.id"
      REQUEST_MODEL = "gen_ai.request.model"
      TURN_ID = "foreman.turn.id"
      TURN_STATE = "foreman.turn.state"
      ERROR_TYPE = "error.type"
      INVOKE_AGENT = "invoke_agent"
      CHAT = "chat"
      EXECUTE_TOOL = "execute_tool"
      INPUT_TOKENS = "gen_ai.usage.input_tokens"
      OUTPUT_TOKENS = "gen_ai.usage.output_tokens"
      TOOL_NAME = "gen_ai.tool.name"
      TOOL_CALL_ID = "gen_ai.tool.call.id"
      TOOL_EXECUTION = "foreman.tool.execution"

      # A span that does nothing, for an API with no tracer.
      class NoSpan
        def set_attribute(_key, _value) = nil
      end

      # Reads a header of a Rack environment for a propagator: `traceparent` is in
      # `HTTP_TRACEPARENT`.
      module RackGetter
        module_function

        def get(env, key) = env["HTTP_#{key.to_s.upcase.tr('-', '_')}"]

        def keys(env) = env.keys.grep(/\AHTTP_/) { |name| name.delete_prefix("HTTP_").downcase.tr("_", "-") }
      end

      module_function

      # True when the host has the OpenTelemetry API gem.
      def api?
        defined?(::OpenTelemetry::Context) && defined?(::OpenTelemetry::Trace) ? true : false
      end

      # The current context, or nil with no API gem. A turn that runs in a new thread starts in
      # this context (see `span`).
      def current_context
        ::OpenTelemetry::Context.current if api?
      end

      # The context in which the span of a request starts, or nil with no API gem. When the host
      # has a current span (for example from its Rack instrumentation), that context stays. If
      # not, the context comes from the `traceparent` and `tracestate` headers of the Rack
      # environment, through the propagator of the host.
      def request_context(env)
        return nil unless api?

        current = ::OpenTelemetry::Context.current
        return current if ::OpenTelemetry::Trace.current_span(current).context.valid?

        ::OpenTelemetry.propagation.extract(env, context: current, getter: RackGetter)
      end

      # Runs the block in the context `context`. With nil, the block runs in the current context.
      def within(context, &)
        return yield if context.nil? || !api?

        ::OpenTelemetry::Context.with_current(context, &)
      end

      # Runs the block in a span of `tracer` (or in a span that does nothing). `kind` is :server,
      # :client or :internal. An error puts its class in `error.type`; the tracer records it.
      # `parent` is a context: the span is a child of its span, also in another thread. `link`
      # is a context: the span starts a new trace and has a link to the span of `link`.
      def span(tracer, name, kind, attributes, parent: nil, link: nil, &block)
        options = { attributes: attributes, kind: kind }
        if link && api?
          parent = ::OpenTelemetry::Context::ROOT
          origin = ::OpenTelemetry::Trace.current_span(link).context
          options[:links] = [::OpenTelemetry::Trace::Link.new(origin)] if origin.valid?
        end
        within(parent) do
          next yield NoSpan.new if tracer.nil?

          tracer.in_span(name, **options) { |current| record_error(current, &block) }
        end
      end

      def record_error(current)
        yield current
      rescue StandardError => e
        current.set_attribute(ERROR_TYPE, e.class.name)
        raise
      end

      # Adds the status of the answer to the span of a request.
      def end_http(current, status)
        current.set_attribute("http.response.status_code", status)
        return if status < 500

        current.set_attribute(ERROR_TYPE, status.to_s)
        return unless defined?(::OpenTelemetry::Trace::Status) && current.respond_to?(:status=)

        current.status = ::OpenTelemetry::Trace::Status.error("The answer has the status #{status}.")
      end
    end
  end
end
