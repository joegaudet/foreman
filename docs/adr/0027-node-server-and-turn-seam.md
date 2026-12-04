# 0027: The Node server and the seam of the turn runner

Status: accepted, 2026-12-04. Milestone M3.

## Context

The Node server and `@foreman-ts/core` were built at the same time (wave 2). The server must
run agent turns, but the turn runner is in core. The protocol does not say how a client
starts an agent turn or answers an approval.

## Decision

- **The order of the checks.** Each request goes through the version, the token, the rate
  limit, the media type and the `authorize` hook, in this order. `GET /foreman/version` needs
  no token. A path with no route gets a JSON:API 404.
- **The core.** The `agents` option gives the core `Agent` of an agent resource. The runtime
  gives the agent the tools of the registry (each `run` goes to the server, a webhook or a
  client), the history (the text of the user and assistant messages), the turn machine and an
  `approve` hook on the approval resources. The core drives the turn and tool-call machines;
  the runtime keeps each state in the resources and sends each event over Dovetail. The id of
  a tool-call resource is `<turn>-<provider call id>`. `loopAgents` makes a `LoopAgent` with the
  provider of the agent and the secret of its `credentialRef`.
- **The seam.** `runTurn(run)` is the lower seam, for a runner that is not a core `Agent`. The `TurnRun` has the session, the
  turn, the agent, the history, the tools and an `AbortSignal`, and the methods `text`,
  `callTool` and `addUsage`. The tests fill it with `FakeProvider`. The server does not have a
  copy of the turn runner.
- **The server owns the machines.** The runtime keeps one session machine, one turn machine
  for each run and one tool-call machine for each call. It sends each event to the machine,
  keeps the new state in the resource, and sends the event to the clients.
- **Turns.** A `POST` of a turn with `author: 'user'` adds a user turn; its `authorId` must be
  the principal, and the turn is `done` at once. The client then adds `user` messages to it.
  A `POST` of a turn with `author: 'agent'` and the agent id starts an agent turn: the session
  machine gets `submit([agent])`. A busy session gives 409. A turn and a message do not
  change after a create; edit and regenerate make a new turn (ADR 0003).
- **The tool router.** The approval policy of the tool chooses `run`, `requestApproval` or
  `deny`. The tool runs in the server (`tools`), at a webhook, or in a client over Dovetail.
  An unknown tool is denied.
- **Approvals.** Only the server makes tool calls and approvals (a client create gets 422). A
  `PATCH` of an approval with `answer: 'approve'` (or `true`) approves the call. Another answer
  denies it. A second answer gets 422.
- **Stop.** `runtime.stop(sessionId)` aborts the runs of a session: the turn gets `cancel` and
  the session gets `stop`. The protocol has no HTTP route for stop yet.
- **Memory.** The machines live in the process. A session that the process did not open
  starts idle.

## Consequences

The tool messages are in the store, but the model gets only the text of the earlier turns; a
part type for tool results needs a change to the protocol. A stop route and a restore of the machines
from the store need a change to the protocol and to the store.
