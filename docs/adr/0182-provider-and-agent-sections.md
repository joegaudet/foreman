# 0182: A guide section for the providers and one for the agents

Status: accepted, 2026-12-04. Wave 7c.

## Decision

- The guide has a `Providers` section (`anthropic`, `openai`, `ollama`, `webllm`) and an
  `Agents` section (`ag-ui`, `a2a`, `mcp`, `agent-sdks`, `cli-agents`), after `Features`.
- The pages `features/open-weight-models.md`, `features/agent-protocols.md` and
  `features/cli-agents.md` are deleted. Their facts are on the new pages.
  `features/agents-and-providers.md` keeps the `Provider` and `Agent` seams, `LoopAgent`, a
  table with a link to each provider and agent page, and how to write an adapter.
- `title()` spells `AG-UI`, `A2A`, `MCP`, `OpenAI`, `WebLLM` and `Agent SDKs`.

## Consequences

Links to the deleted pages go to the new pages.
