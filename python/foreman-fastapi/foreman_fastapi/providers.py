"""The model providers of the agent loop, over HTTP with server-sent events (ADR 0130).

A provider has `chat(request, cancel, on_text)`. The request has `model`, `system`, `messages`
(each {"role", "parts"}) and `tools` ({"name", "description", "inputSchema"}). The answer is
{"parts", "stopReason", "usage"}. A tool call of the model is the part
{"type": "tool-use", "id", "name", "arguments"}. `on_text` gets each text delta. `cancel` is a
threading.Event: the provider stops between two chunks when it is set.

`transport(url, headers, body)` gives (status, chunks of bytes). The default transport uses
urllib, so the package needs no HTTP library. The tests give the recordings of
packages/provider-*/recordings.
"""

import json
import urllib.error
import urllib.request


class ProviderError(Exception):
    """A provider error: an HTTP status, an error event, or a cancel (code "cancelled")."""

    def __init__(self, message, status=None, code="provider-error"):
        super().__init__(message)
        self.status = status
        self.code = code


def urllib_transport(url, headers, body):
    request = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        response = urllib.request.urlopen(request, timeout=600)
    except urllib.error.HTTPError as error:
        return error.code, [error.read()]
    return response.status, iter(lambda: response.read1(65536), b"")


def _events(chunks, cancel):
    """The `data` of each server-sent event, as parsed JSON. "[DONE]" ends the stream."""
    buffer = b""
    for chunk in chunks:
        if cancel.is_set():
            raise ProviderError("The turn was stopped.", code="cancelled")
        buffer += chunk
        while b"\n\n" in buffer:
            block, buffer = buffer.split(b"\n\n", 1)
            data = "\n".join(
                line[5:].strip() for line in block.decode("utf-8").splitlines() if line.startswith("data:")
            )
            if data == "[DONE]":
                return
            if data:
                yield json.loads(data)
    if cancel.is_set():
        raise ProviderError("The turn was stopped.", code="cancelled")


def _usage(input_tokens=0, output_tokens=0, cache_read=0, cache_write=0):
    # inputTokens includes the cache tokens (ADR 0015).
    return {
        "inputTokens": input_tokens,
        "outputTokens": output_tokens,
        "cacheReadTokens": cache_read,
        "cacheWriteTokens": cache_write,
    }


def _send(transport, url, headers, body):
    status, chunks = transport(url, {"content-type": "application/json", **headers}, json.dumps(body).encode("utf-8"))
    if not 200 <= status < 300:
        text = b"".join(chunks).decode("utf-8", "replace")
        raise ProviderError(f"The provider answered {status}: {text[:500]}", status=status)
    return chunks


def _result_text(part):
    return json.dumps(part.get("error") or part.get("result"))


class AnthropicProvider:
    """The Anthropic Messages API."""

    def __init__(self, api_key=None, base_url=None, transport=None, max_tokens=4096, version="2023-06-01"):
        self.api_key = api_key
        self.base_url = (base_url or "https://api.anthropic.com").rstrip("/")
        self.transport = transport or urllib_transport
        self.max_tokens = max_tokens
        self.version = version

    @staticmethod
    def _block(part):
        kind = part["type"]
        if kind == "text":
            return {"type": "text", "text": part["text"]}
        if kind == "thinking":
            return {"type": "thinking", "thinking": part["text"], "signature": part.get("signature") or ""}
        if kind == "tool-use":
            return {"type": "tool_use", "id": part["id"], "name": part["name"], "input": part["arguments"]}
        if kind == "tool-result":
            block = {"type": "tool_result", "tool_use_id": part["toolCall"], "content": _result_text(part)}
            return {**block, "is_error": True} if part.get("error") else block
        return None

    def chat(self, request, cancel, on_text):
        body = {
            "model": request["model"],
            "max_tokens": self.max_tokens,
            "stream": True,
            "messages": [
                {"role": m["role"], "content": [b for b in map(self._block, m["parts"]) if b]} for m in request["messages"]
            ],
        }
        if request.get("system"):
            body["system"] = request["system"]
        if request.get("tools"):
            body["tools"] = [
                {"name": t["name"], "description": t.get("description", ""), "input_schema": t["inputSchema"]}
                for t in request["tools"]
            ]
        headers = {"x-api-key": self.api_key or "", "anthropic-version": self.version}
        chunks = _send(self.transport, f"{self.base_url}/v1/messages", headers, body)
        blocks, json_text, usage, stop = {}, {}, _usage(), None
        for event in _events(chunks, cancel):
            kind = event.get("type")
            if kind == "message_start":
                u = event["message"].get("usage", {})
                read, write = u.get("cache_read_input_tokens") or 0, u.get("cache_creation_input_tokens") or 0
                usage = _usage(u.get("input_tokens", 0) + read + write, u.get("output_tokens", 0), read, write)
            elif kind == "content_block_start":
                block = event["content_block"]
                if block["type"] == "text":
                    blocks[event["index"]] = {"type": "text", "text": block.get("text", "")}
                elif block["type"] == "thinking":
                    blocks[event["index"]] = {"type": "thinking", "text": "", "signature": ""}
                elif block["type"] == "tool_use":
                    blocks[event["index"]] = {"type": "tool-use", "id": block["id"], "name": block["name"], "arguments": {}}
                    json_text[event["index"]] = ""
            elif kind == "content_block_delta":
                part, delta = blocks.get(event["index"]), event["delta"]
                if delta["type"] == "text_delta":
                    part["text"] += delta["text"]
                    on_text(delta["text"])
                elif delta["type"] == "thinking_delta":
                    part["text"] += delta["thinking"]
                elif delta["type"] == "signature_delta":
                    part["signature"] += delta["signature"]
                elif delta["type"] == "input_json_delta":
                    json_text[event["index"]] += delta["partial_json"]
            elif kind == "content_block_stop" and json_text.get(event["index"]):
                blocks[event["index"]]["arguments"] = json.loads(json_text[event["index"]])
            elif kind == "message_delta":
                stop = event["delta"].get("stop_reason")
                usage["outputTokens"] = event.get("usage", {}).get("output_tokens", usage["outputTokens"])
            elif kind == "error":
                raise ProviderError(event.get("error", {}).get("message", "The provider sent an error."))
        return {"parts": [blocks[i] for i in sorted(blocks)], "stopReason": stop, "usage": usage}


class OpenAIProvider:
    """The OpenAI Chat Completions API, also for OpenAI-compatible servers and Ollama."""

    def __init__(self, api_key=None, base_url=None, transport=None):
        self.api_key = api_key
        self.base_url = (base_url or "https://api.openai.com/v1").rstrip("/")
        self.transport = transport or urllib_transport

    @staticmethod
    def _messages(request):
        out = [{"role": "system", "content": request["system"]}] if request.get("system") else []
        for message in request["messages"]:
            text = "".join(p["text"] for p in message["parts"] if p["type"] == "text")
            calls = [
                {"id": p["id"], "type": "function", "function": {"name": p["name"], "arguments": json.dumps(p["arguments"])}}
                for p in message["parts"]
                if p["type"] == "tool-use"
            ]
            results = [p for p in message["parts"] if p["type"] == "tool-result"]
            if text or calls:
                out.append({"role": message["role"], "content": text or None, **({"tool_calls": calls} if calls else {})})
            out += [{"role": "tool", "tool_call_id": p["toolCall"], "content": _result_text(p)} for p in results]
        return out

    def chat(self, request, cancel, on_text):
        body = {
            "model": request["model"],
            "stream": True,
            "stream_options": {"include_usage": True},
            "messages": self._messages(request),
        }
        if request.get("tools"):
            body["tools"] = [
                {
                    "type": "function",
                    "function": {"name": t["name"], "description": t.get("description", ""), "parameters": t["inputSchema"]},
                }
                for t in request["tools"]
            ]
        headers = {"authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        chunks = _send(self.transport, f"{self.base_url}/chat/completions", headers, body)
        text, calls, usage, stop = "", {}, _usage(), None
        for event in _events(chunks, cancel):
            if event.get("error"):
                raise ProviderError(event["error"].get("message", "The provider sent an error."))
            for choice in event.get("choices") or []:
                delta = choice.get("delta") or {}
                if delta.get("content"):
                    text += delta["content"]
                    on_text(delta["content"])
                for call in delta.get("tool_calls") or []:
                    entry = calls.setdefault(call["index"], {"id": None, "name": None, "arguments": ""})
                    function = call.get("function") or {}
                    entry["id"] = call.get("id") or entry["id"]
                    entry["name"] = function.get("name") or entry["name"]
                    entry["arguments"] += function.get("arguments") or ""
                stop = choice.get("finish_reason") or stop
            if event.get("usage"):
                u = event["usage"]
                cached = (u.get("prompt_tokens_details") or {}).get("cached_tokens") or 0
                usage = _usage(u.get("prompt_tokens", 0), u.get("completion_tokens", 0), cached)
        parts = [{"type": "text", "text": text}] if text else []
        parts += [
            {"type": "tool-use", "id": c["id"], "name": c["name"], "arguments": json.loads(c["arguments"] or "{}")}
            for _, c in sorted(calls.items())
        ]
        return {"parts": parts, "stopReason": stop, "usage": usage}


def provider_for(vault, transport=None):
    """A `provider_for(agent, provider_record)` for the Runtime: the provider of the record of
    the agent, with the key from the vault (the `credentialRef` of the record)."""

    def choose(agent, record):
        if record is None:
            raise ProviderError("The agent has no provider.")
        attributes = record["attributes"]
        ref = attributes.get("credentialRef")
        key = vault.resolve(ref) if ref else None
        options = {"api_key": key, "base_url": attributes.get("baseUrl"), "transport": transport}
        if attributes["kind"] == "anthropic":
            return AnthropicProvider(**options)
        if attributes["kind"] in ("openai", "openai-compatible", "ollama"):
            return OpenAIProvider(**options)
        raise ProviderError(f"The server cannot run the provider kind {attributes['kind']}.")

    return choose
