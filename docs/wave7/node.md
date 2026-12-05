# Wave 7b: node

- ADR 0120: the bytes of an attachment go to an `AttachmentStore`; a size limit (422), one
  upload (409); the stop and content routes take no JSON:API body.
- ADR 0121: a spent session budget refuses the next agent turn with 429 `budget-exceeded` and
  no `Retry-After`; each model request adds to `used`.
- ADR 0122: a multi-agent turn makes the next turn for each agent of the queue, with `parent`;
  a stop ends the queue; `session-busy` while an agent holds the turn.
- ADR 0123: the scripted conformance agents are a `RunTurn` (`conformanceTurn`); `TurnRun` has
  `thinking`; the one-server conformance test deletes the agents and tools between cases.
  ADR 0103 replaced `conformanceTurn`: the conformance setup now uses `conformanceAgents` (an
  `AgentFactory`) through the `agents` seam, and `conformanceTurn` is not exported.
- ADR 0124: a `SnapshotStore` keeps the machine snapshots; after a restart, `restoreMachine`
  restores them; an approval answer sends `tool.resume` and resumes the tool call.
- ADR 0125: with the `memory` option, the server wraps each core Agent with `withMemory`, scope
  `{ session, user }`; `config.memory: false` turns it off. New dependency
  `@foreman-ts/memory` (workspace).
- ADR 0126: the bridge watches the frames of each Dovetail connection; a join ack, a leave, a
  close and a heartbeat timeout (default 60 s) change the members, and the server sends
  `presence`.
- ADR 0127: the `invoke_agent` span links to the `POST /foreman/turns` span; `listen()` makes
  its own `ws` server.
