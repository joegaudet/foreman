# 0144: The prompt and the times in the inspector

Status: accepted, 2026-12-04. Wave 7b, `ember`. It changes ADR 0061.

## Context

ADR 0061 showed the nearest user message as the prompt, and needed an `InspectorTrace` for the
times. ADR 0101 adds `turn.startedAt` and `turn.endedAt`. The protocol has no field for the
full prompt that the server makes.

## Decision

- **Times in the session.** `ChatTurn` keeps `startedAt`, `endedAt` and `firstTokenAt`, and
  `ChatToolCall` keeps `startedAt` and `endedAt`. The turn resource gives `startedAt` and
  `endedAt`. Else the `at` time of the first event of the turn, of the first `token.delta`, and
  of `finish`, `fail` or `cancel` gives them. A tool call starts at `run` or `approve` (or its
  first event) and ends at `succeed`, `fail`, `deny` or `cancel`. The session keeps these few
  times, not each event.
- **Latency.** The inspector uses the trace first, when the host gives one, because it also
  counts the time before the turn starts. Else it uses the times of the turn.
- **Prompt.** The prompt of a turn is the history that the client has: the turns of the path
  before it, from the first one, as `<author>: <text>`. A user turn is the last message of its
  own prompt. The panel says that the server adds the system prompt, the skills and the tools.
  There is no new protocol field.

## Consequences

An app with no trace gets the latency. The system prompt, the skills and the tool definitions
stay on the server.
