# 0122: Multi-agent turns on the Node server

Status: accepted, 2026-12-04. Wave 7b, node.

## Context

ADR 0101 adds the relationship `agents` and the attribute `mode` to `POST /foreman/turns`.
The server makes one turn for each agent, and each next turn has the turn before it as
`parent`. The session machine already has a queue of agents.

## Decision

- `authorId` must be the first agent of `agents`. Another value gets 422.
- When the turn has a `mode` that is not the mode of the session, the session changes to it
  first (the session must be idle).
- The session machine gets `submit` with all the agents. When a turn ends, `agentDone` gives
  the turn to the next agent of the queue. The server then makes the next turn (author
  `agent`, the same `mode`, `parent` the turn before it) and runs it.
- A stop of a turn, or of the session, ends the queue. No next turn starts.
- A new turn while an agent holds the turn (`agentTurn` or `handoff`) gets 409
  `session-busy`. This applies to user turns and agent turns.

## Consequences

`settled(turnId)` of the first turn resolves when the last agent is done. A client sees the
next turns in the store feed of the session room.
