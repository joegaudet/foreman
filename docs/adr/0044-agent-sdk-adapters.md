# 0044: The agent SDK adapters

Status: accepted, 2026-12-04. Milestone M7.

## Context

ADR 0004 asks for agents on the Claude Agent SDK, Vercel AI SDK agents, LangGraph and the
OpenAI Agents SDK. The SDKs are large and optional peers of `@foreman-ts/agent-sdk`.

## Decision

- One subpath and one tsup entry for each SDK: `./claude`, `./ai`, `./langgraph`,
  `./openai-agents`. The root has only the prompt helpers.
- Each adapter takes the SDK object by injection (`query`, an AI SDK agent, a LangGraph
  client, an OpenAI Agents runner and agent). Without it, the Claude, LangGraph and OpenAI
  adapters load the SDK with a dynamic import. The SDK types are type imports only.
- The SDK runs its own tools and permissions. The adapter gives each call as a remote call.
- **Claude Agent SDK**: `includePartialMessages` for text deltas (the text of an assistant
  message that streamed is not given again), an `AbortController` on the signal, usage and
  `total_cost_usd` from the result, and no subagent messages. The earlier history goes in
  the prompt as a transcript.
- **AI SDK**: `agent.stream({ messages, abortSignal })` and the full stream.
- **LangGraph**: `runs.stream` with `messages-tuple`. Stateless with the full history, or a
  thread with the new message only.
- **OpenAI Agents SDK**: `runner.run(agent, items, { stream: true, signal })` and the run
  events.

## Consequences

The tests use the real AI SDK `ToolLoopAgent` with `MockLanguageModelV4`, the real OpenAI
Agents `Runner` with a fake `Model`, the real LangGraph `Client` with recorded SSE, and a fake
`query` with recorded Claude SDK messages. The Claude and LangGraph recordings are written from
the documented formats, not from live runs. Foreman tools are not given to the SDKs yet.
