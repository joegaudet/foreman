# 0154: Foreman tools in the agent SDKs

Status: accepted, 2026-12-04. Wave 7, adapters.

## Context

ADR 0044: each SDK runs its own tools, and Foreman tools are not given to the SDKs. A host
wants an SDK agent to call the tools of the registry, with the approval policy of Foreman
(ADR 0009).

## Decision

- **The bridge.** `ToolBridge` (`@foreman-ts/agent-sdk`, internal) gives the SDK a function
  that waits for the result of a Foreman call. The body of the adapter reads the stream of the
  SDK and the calls of the bridge at the same time (`merge`), so the SDK can wait. A call goes
  to `AgentTurn.toolCall(..., { local: true })` and `AgentTurn.runTools()`: the argument check,
  the approval policy, the `approve` function and the tool router. No change of core.
- **The id.** The bridge uses the id of the SDK when the SDK gives it (`toolCallId` of the AI
  SDK, `details.toolCall.callId` of the OpenAI Agents SDK). The Claude SDK does not give it to
  a tool handler, so the adapter takes the id of the first open `tool_use` block of the same
  tool; with none, the bridge makes an id.
- **The stream.** A stream event of a Foreman tool call is not a remote call: the adapter skips
  it, and the bridge gives the events of the call.
- **The SDKs.**
  - AI SDK: `agent` can be a function that gets the Foreman tools as a tool set
    (`dynamicTool` with `jsonSchema`) for each turn.
  - OpenAI Agents SDK: `agent.clone` with more function tools (`strict: false`, the schema in
    the non-strict form of the SDK).
  - Claude Agent SDK: an in-process MCP server `foreman` (an `McpServer` with JSON Schema
    handlers) in `options.mcpServers`, and its tools in `allowedTools`, because Foreman
    decides each call.
- A failed or denied call is an error for the model: `execute` throws, or the MCP result has
  `isError`.

## Consequences

`@modelcontextprotocol/sdk` is a dev dependency and an optional peer dependency of
`@foreman-ts/agent-sdk`. The lockfile line of the importer was added by hand, because
`pnpm install --offline` did not have the metadata to resolve it again; a later
`pnpm install --offline` keeps it. The tests use the real AI SDK `ToolLoopAgent`, the real
OpenAI Agents `Runner`, and a fake Claude `query` that calls the real MCP server with an MCP
client.
