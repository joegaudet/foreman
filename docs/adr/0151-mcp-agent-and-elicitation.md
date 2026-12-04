# 0151: McpAgent, and MCP elicitation for approvals

Status: accepted, 2026-12-04. Wave 7, adapters.

## Context

ADR 0047 served a Foreman agent as an MCP tool, but an `ask` tool of that agent was always
denied, and a remote agent over MCP (`McpAgent`) was not done. Wave 7 made
`@foreman-ts/core` and `@foreman-ts/test-support` dependencies of `@foreman-ts/agent-mcp`.
MCP has elicitation: a server asks the client for an answer while a request runs.

## Decision

- **The server.** When the client has the elicitation capability, the turn of the served agent
  gets an `approve` function. It sends a form elicitation with an empty schema. Its `_meta`
  has the call under `foreman/tool-call` (`id`, `name`, `arguments`). `accept` approves; each
  other action denies, with the action as the reason. Without the capability, the call is
  denied (`no-approver`), as before.
- **The client.** `McpClient.connect` takes an `elicit` handler. With it, the client declares
  the elicitation capability (form and URL modes). `callTool` takes `onProgress`.
- **McpAgent.** It calls the agent tool with `prompt` and `history`, streams the progress
  messages as text, and fails the turn on an error result. An elicitation with
  `foreman/tool-call` is a deferred remote call: `AgentTurn.approveCall` asks the person. An
  approved call ends with a short ok result, because the remote agent keeps the real result.
  Another elicitation (a form) goes to the `elicit` function of the config; without it, the
  agent declines. The signal cancels the call of the tool, and the SDK tells the server.
- The connection stays open between turns. `close()` closes it. Elicitations go to the turn
  that runs: one turn at a time for each `McpAgent`.

## Consequences

`McpAgent` passes the contract suite on `agentMcpServer` of a `ScriptedAgent` (text, history,
error, cancel and approval). A form elicitation does not become a Foreman form step, because
core has no form step for adapters (no `RunOptions` function and no `AgentTurn` method). The
`elicit` function is the hook until core has one.
