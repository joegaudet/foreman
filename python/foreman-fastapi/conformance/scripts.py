"""The scripted agents of the server under test (packages/conformance/README.md).

An agent with `config.conformance` runs a script, not a model: `wait`, `reply` or `ask`.
"""

from foreman_fastapi.providers import ProviderError

NO_USAGE = {"inputTokens": 0, "outputTokens": 0, "cacheReadTokens": 0, "cacheWriteTokens": 0}


class ScriptedProvider:
    def __init__(self, script):
        self.script = script

    def chat(self, request, cancel, on_text):
        if self.script == "wait":
            cancel.wait()
            raise ProviderError("The turn was stopped.", code="cancelled")
        if self.script == "reply":
            parts = [{"type": "thinking", "text": "conformance", "signature": "conformance"}, {"type": "text", "text": "ok"}]
        elif any(part["type"] == "tool-result" for part in request["messages"][-1]["parts"]) if request["messages"] else False:
            parts = []
        else:
            parts = [{"type": "tool-use", "id": "conformance-call", "name": "conformance-ask", "arguments": {}}]
        return {"parts": parts, "stopReason": "end", "usage": dict(NO_USAGE)}


def provider_for(agent, _provider):
    return ScriptedProvider(agent["attributes"]["config"].get("conformance"))


TOOLS = {"conformance-ask": lambda _arguments: "ok"}
