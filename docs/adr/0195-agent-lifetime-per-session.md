# 0195: One agent for each session in the Node server

Status: accepted, 2026-12-04. Wave 7d, server2. It completes the wiring of ADR 0153 and
ADR 0157.

## Context

The Node server calls the `AgentFactory` for each turn and never closes the agent. An
`AcpAgent` with `keepSession` must serve one Foreman session and get `close()` when the session
ends (ADR 0157). With a new agent for each turn, it lost its session and left its process open.

## Decision

- The core `Agent` gets two optional members: `perSession` (true when the agent keeps state
  for one conversation) and `close()`. `AcpAgent.perSession` is `keepSession`.
- The runtime keeps an agent with `perSession` in a map by session id and agent id, and gives
  it to the next turns of the session. The factory runs one time for each session.
- `SessionRuntime.closed(session)` (the delete of a session) and the new
  `SessionRuntime.closeAgents()` call `close()` of the kept agents. `ForemanServer.close()`
  calls `closeAgents()`. An error of `close()` goes to `onError`.
- An agent without `perSession` does not change: a new one for each turn, and no `close()`.

## Consequences

A kept agent keeps the tools of its first turn, and does not see a change of its agent
resource until the session ends. It is in the memory of one process: after a restart, the
first turn makes a new agent.
