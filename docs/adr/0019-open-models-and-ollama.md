# 0019: Tool-call repair for open models, and native Ollama

Status: accepted, 2026-12-04. Milestone M1.

## Context

ADR 0004 asks the OpenAI-compatible provider to repair the tool-call output of open models,
and asks for a native Ollama provider with model pull, list and keep-alive.

## Decision

- **Repair, on by default.** When the request has tools, `provider-openai` repairs:
  - arguments: a code fence, text around the value, trailing commas, single quotes, Python
    values, brackets and strings that are not closed, and JSON in a JSON string;
  - calls in the text: `<tool_call>` tags, `[TOOL_CALLS]`, `<|python_tag|>`, and a JSON object
    or list at the start of the answer (fenced or not), with `arguments`, `parameters` or
    `input`. Each call must name a tool of the request, so a JSON answer is not a call;
  - calls with no id or no index, and a `stop` finish with calls (it becomes `tool-use`).
- **Streaming.** Plain text goes out at once. From a marker, or from JSON at the start of the
  answer, the provider holds the text to the end of the answer. Held text with no valid call
  goes out as text at the end.
- **Arguments that cannot be repaired** give an `error` chunk, not a call with wrong
  arguments.
- **Ollama.** `provider-ollama` uses `/api/chat` (NDJSON), `/api/pull`, `/api/tags` and
  `/api/generate` with no prompt for keep-alive (`unload` sends 0). A tool result has the
  `tool_name` of its call. The OpenAI-compatible API of Ollama (`/v1`) uses
  `provider-openai`.

## Consequences

An answer that starts with JSON or a code fence streams only at its end when the request has
tools. `repairToolCalls: false` turns the repair off.
