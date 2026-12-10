# 0141: Skill toggles for one session

Status: accepted, 2026-12-04. Wave 7b, `ember`.

## Context

ADR 0033 sent a skill toggle as a PATCH of the skill in the registry, which changed the skill
for every session. ADR 0101 adds `session.skills`: the names that a session turns on and off
for itself. The conformance case `session-skills` uses skill names.

## Decision

- `ChatSession.sessionSkills` holds `{ enabled, disabled }`. A toggle takes the name out of
  both lists and puts it in one list. The `skill` command has the new value in `skills`, and
  the connection sends a PATCH of the session with it.
- A session resource with `skills` sets the lists and turns each named skill on or off. A
  pinned skill stays on.
- A refused toggle rolls back the skill and the lists.
- The session also reads `usage` and `costUsd` from the session resource. `<TurnBar>` shows
  them (`Session: $0.04, 18,200 in, 2,150 out`).

## Consequences

The `skill` command keeps the id of the skill in `skill` for the UI, and the server gets only
names.
