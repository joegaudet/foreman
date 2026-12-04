# frozen_string_literal: true

# The scripted agents of the server under test (packages/conformance/README.md): an agent with
# `config.conformance` runs a script, not a model.
module ConformanceScripts
  # The provider of a script: `wait`, `reply` or `ask`.
  class Provider
    def initialize(script) = @script = script

    def chat(request, cancel)
      case @script
      when "wait"
        cancel.wait
        raise Foreman::Harness::Cancelled, "The turn was stopped."
      when "reply"
        answer([{ "type" => "thinking", "text" => "conformance", "signature" => "conformance" },
                { "type" => "text", "text" => "ok" }])
      when "ask"
        asked = request["messages"].any? { |message| message["parts"].any? { |part| part["type"] == "tool-result" } }
        answer(asked ? [] : [{ "type" => "tool-use", "id" => "ask", "name" => "conformance-ask", "arguments" => {} }])
      else raise ArgumentError, "No conformance script #{@script}."
      end
    end

    private

    def answer(parts)
      { "parts" => parts, "stopReason" => "end_turn",
        "usage" => { "inputTokens" => 1, "outputTokens" => 1, "cacheReadTokens" => 0, "cacheWriteTokens" => 0 } }
    end
  end

  PROVIDER_FOR = ->(agent, _provider) { Provider.new(agent["attributes"]["config"]["conformance"]) }
  TOOLS = { "conformance-ask" => ->(_arguments) { "ok" } }.freeze
end
