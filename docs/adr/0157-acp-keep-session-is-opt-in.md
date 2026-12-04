# 0157: The open ACP session is opt-in

Status: accepted, 2026-12-04. Wave 7, adapters. Amends ADR 0153.

## Context

ADR 0153 kept the ACP session open between turns by default. `TurnInput` has no session id,
so one `AcpAgent` has one session. A host that uses one `AcpAgent` for many Foreman sessions
then sends two conversations into one CLI-agent session.

## Decision

- `AcpAgent` takes `keepSession` (default false). Without it, each turn starts the process,
  makes a session with the transcript, and stops the process after the turn, as in ADR 0045.
- With `keepSession: true`, the behavior of ADR 0153 applies. The host makes one `AcpAgent`
  for each Foreman session and calls `close()` when that session ends.

## Consequences

The default cannot mix sessions. The live ACP test uses `keepSession: true`.
