# 0152: A2A input-required tasks continue in the next turn

Status: accepted, 2026-12-04. Wave 7, adapters.

## Context

ADR 0043: an `input-required` task ends the turn, and the next turn starts a new task. The
remote agent then loses the task that waits for the answer of the user.

## Decision

- `A2AAgent` keeps, for each context id, the task that ended a turn in `input-required` or
  `auth-required`. The next turn of that context sends its message with the `taskId` of that
  task. Each other status of the task (working, completed, failed and more) removes it.
- A turn always takes the task out of the map first, so a cancelled or failed turn does not
  continue it. The stop of a continued task sends `CancelTask` for it at once.

## Consequences

The map is on the agent instance, in memory. A restart of the process starts new tasks. The
state of the task is not on the Foreman turn; the answer of the agent is the question.
