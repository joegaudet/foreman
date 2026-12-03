# 0003: Switchyard machines own the state

Status: accepted, 2026-12-03. Decisions 7 and 9.

## Decision

`@foreman-ts/machines` defines three Switchyard machines. The server and the client use the
same definitions.

- **Session:** `idle`, `userTurn`, `agentTurn`, `handoff`, `paused`, `closed`. It holds the
  turn mode: strict, round robin, moderator or handoff.
- **Turn** (one for each turn): `pending`, `streaming`, `awaitingTool`, `awaitingHuman`,
  `done`, `error`, `cancelled`. A human-in-the-loop step is the `awaitingHuman` state with a
  kind: approval, form or choice.
- **Tool call** (one for each call): `proposed`, `awaitingApproval`, `running`, `succeeded`,
  `failed`, `denied`, `cancelled`.

History operations (edit, regenerate, branch) make a new turn with a `parent` link. A thread
is a tree of turns. The UI shows one path and a branch navigator.

The server is the authority. It sends machine events over Dovetail. Clients apply the same
events to their copy of the machine.

## Consequences

The model tests of Switchyard cover each machine. UI components read state from the machines
only.
