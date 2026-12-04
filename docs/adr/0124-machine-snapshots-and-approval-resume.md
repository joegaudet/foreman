# 0124: Machine snapshots and the resume of a tool call on the Node server

Status: accepted, 2026-12-04. Wave 7b, node.

## Context

ADR 0101 adds `restoreMachine(name, snapshot)` and the session event `tool.resume`. Before
wave 7, the Node server kept its machines only in memory. After a restart, each session
started idle, and an approval answer for a turn of the old process changed nothing.

## Decision

- A `SnapshotStore` (`get`, `put`, `delete`, key `<machine>:<id>`) keeps the snapshot of each
  machine after each event. `MemorySnapshotStore` is the default. A host gives a durable store
  with the option `snapshots`.
- The runtime loads the machine of a session from its snapshot the first time that it needs
  it. So `machineOf` and `isBusy` are async.
- An approval answer sends `tool.resume`. The run that waits for the approval gets the answer
  from this event, also in the same process.
- When no run of the process waits for the approval (after a restart), the server restores the
  turn and tool-call machines, runs the tool call (or denies it), and keeps the result. Then the
  turn fails with a message that tells the user to start a new turn, and the session goes idle.
  The server cannot go on with the run of the model: the core runner cannot start again in the
  middle of a turn.
- A stop of a turn that no process runs restores its machines, cancels the turn and its open
  tool calls, and sets the session idle.
- A tool call of a core `Agent` has no machine in the server (the core sends its events), so
  it has no snapshot. After a restart, an answer for it changes only the approval.

## Consequences

A restart keeps the result of an approved tool call. The model sees it in the next turn when
the core puts tool results in the history (the `loop` agent of wave 7b).

The snapshots of turns and tool calls stay in the store after the turn ends. The snapshot of
a session goes at the delete of the session only when the process has the session machine. A
durable store must clean up old keys itself.
