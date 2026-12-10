# 0045: CLI agents over ACP and plain stdio

Status: accepted, 2026-12-04. Milestone M7.

## Context

ADR 0004 asks for CLI agents (Claude Code, Codex, Gemini CLI) over ACP and plain stdio, Node
only. `@agentclientprotocol/sdk` 2.12.1 has a `client()` app with handlers and an
`ndJsonStream` on web streams.

## Decision

- Each turn starts the process and ends it after the turn. A CLI agent takes one prompt, so
  the earlier history goes in front of the last message as a transcript.
- **ACP** (`AcpAgent`): `initialize`, `session/new` (`cwd`, `mcpServers`), `session/prompt`.
  `agent_message_chunk` gives text; `tool_call` and `tool_call_update` give a deferred remote
  call that `in_progress` runs and `completed` or `failed` ends. A
  `session/request_permission` request goes to the `approve` function of the run
  (`AgentTurn.approveCall`), and the answer selects an allow or a reject option. The signal
  sends `session/cancel`, and the process stops after `cancelGraceMs`.
- **Plain stdio** (`StdioAgent`): the prompt goes to stdin or to `promptArgs`; stdout is the
  text; a code that is not 0 fails the turn with the end of stderr.
- The process streams are wrapped as web streams by hand, because the Node `toWeb` types do
  not match the DOM stream types of the SDK.

## Consequences

The tests run fake CLI agents in child processes: an ACP agent on the agent side of the same
SDK, and a stdio agent. No real Claude Code, Codex or Gemini CLI runs in the gate. A session
does not stay open between turns.
