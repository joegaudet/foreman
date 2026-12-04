# 0153: ACP sessions stay open between turns

Status: accepted, 2026-12-04. Wave 7, adapters. Amended by ADR 0157: the open session is
opt-in.

## Context

ADR 0045 started the CLI agent for each turn and sent the history as a transcript. A CLI
agent then loses its own state (files that it read, its plan) after each turn, and each turn
pays the start time of the process.

## Decision

- `AcpAgent` keeps the process, the connection and the session id after a turn that ends
  well. The next turn sends `session/prompt` on the same session with only the last user
  message. A new session gets the transcript, as before.
- `close()` stops the open session: it closes stdin and kills the process after
  `cancelGraceMs`. The host calls it when the Foreman session ends.
- The stop of a turn sends `session/cancel`, then closes the session. A failed turn (an error
  of the prompt request, a refusal, a process that stopped) closes it too. The next turn
  starts a new process.
- The handlers of the connection send the updates and the permission requests to the queue
  of the turn that runs. A permission request between turns is cancelled.
- One `AcpAgent` has one session and runs one turn at a time. `StdioAgent` does not change.

## Consequences

The Node server must call `close()` of each `AcpAgent` when a session ends (wiring for the
`node` scope). A host that serves many Foreman sessions makes one `AcpAgent` for each of them.
