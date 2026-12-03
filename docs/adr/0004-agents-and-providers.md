# 0004: Agents and providers

Status: accepted, 2026-12-03. Decisions 8 and 13.

## Decision

- A `Provider` streams model output for one request. An `Agent` runs turns. The built-in
  agent is a loop over a `Provider`.
- Providers: Anthropic, OpenAI and all OpenAI-compatible endpoints (OpenRouter, Ollama, vLLM,
  llama.cpp, Groq, Together, Fireworks), native Ollama, and WebLLM in the browser. The
  OpenAI-compatible provider repairs tool-call output from open models that do not follow the
  format.
- Remote agents: AG-UI, A2A and MCP. Agent SDKs: the Claude Agent SDK, Vercel AI SDK agents,
  LangGraph and the OpenAI Agents SDK. CLI agents: ACP and plain stdio (Claude Code, Codex,
  Gemini CLI), Node only.
- Every agent adapter passes the agent contract suite in `@foreman-ts/test-support`.

## Consequences

Tests use recorded streams and `FakeProvider`. Live tests are opt-in scripts outside the gate.
