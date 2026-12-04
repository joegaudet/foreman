# 0047: A Foreman agent as an MCP server

Status: accepted, 2026-12-04. Milestone M7.

## Context

ADR 0028 gave `@foreman-ts/agent-mcp` the MCP client. M7 adds the server part: an agent as an
MCP server. The package depends only on `@foreman-ts/protocol` and the MCP SDK, so it cannot
import `Agent` from core without a change of the lockfile.

## Decision

- `agentMcpServer(agent, options)` gives a low-level `Server` of the SDK with one tool (the
  name of the agent, or `toolName`). The tool takes `prompt` and an optional `history`, runs one
  turn with the turn id `mcp-<n>`, and gives the answer as text and as structured content
  (`state`, `text`). A failed or cancelled turn gives an error result.
- Each text piece goes out as a progress notification when the client gives a progress token.
  A cancel of the client aborts the signal of the turn.
- The agent has a structural type (`ServableAgent`, `ServedEvent`). Each core `Agent` fits it.
- The turn has no `approve` function, so an `ask` tool is denied (`no-approver`).

## Consequences

The server is not an `Agent`, so its tests cover the scenarios of the contract suite (text,
history, error, cancel) without the suite. A remote agent over MCP (an `McpAgent` that calls
the tool of a server) needs `@foreman-ts/core` as a dependency of `@foreman-ts/agent-mcp`; it
is not done. MCP elicitation for approvals is not done.
