# frozen_string_literal: true

module Foreman
  module Harness
    # OpenTelemetry spans with no gem (ADR 0065). The host gives a tracer with the shape of the
    # OpenTelemetry API: `in_span(name, attributes:, kind:) { |span| ... }`, and spans with
    # `set_attribute`. `OpenTelemetry.tracer_provider.tracer("foreman-harness")` is one. With no
    # tracer, the API makes no span. The names follow the GenAI and HTTP semantic conventions, as
    # in the Node server.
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

      module_function

      # Runs the block in a span of `tracer` (or in a span that does nothing). `kind` is :server,
      # :client or :internal. An error puts its class in `error.type`; the tracer records it.
      def span(tracer, name, kind, attributes)
        return yield NoSpan.new if tracer.nil?

        tracer.in_span(name, attributes: attributes, kind: kind) do |current|
          yield current
        rescue StandardError => e
          current.set_attribute(ERROR_TYPE, e.class.name)
          raise
        end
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
