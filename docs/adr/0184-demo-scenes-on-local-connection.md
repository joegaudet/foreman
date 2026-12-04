# 0184: The demo scenes run on LocalConnection

Status: accepted, 2026-12-04. Wave 7d, `ember2`. It changes ADR 0180.

## Decision

- The `Two agents`, `History` and `Approvals` scenes run on `LocalConnection` (ADR 0183). The
  agents and history scenes use `LoopAgent` with a `ReplayProvider` of one recorded stream for
  each answer, with the pace of the demo. The approvals scene uses `runAgentTurn`: a
  `book_room` tool with the policy `ask`, then `askForm`. `LoopAgent` does not ask for forms
  (ADR 0158).
- The agents scene starts in `round-robin` with `session.setMode`.
- `RecordedConnection` stays for the `Generative UI` scene only. `ContentPart` and
  `AgentEvent` of core have no `ui` part, so no core agent can give one.
- The demo shows `commandError` and `streamError` from the block of `<Chat>` (ADR 0188).

## Consequences

The scenes run real agents and the real turn and tool-call machines of core. The recorded
frames of the other scenes are gone. When core has a `ui` part, the last scene can move too,
and `RecordedConnection` can go.
