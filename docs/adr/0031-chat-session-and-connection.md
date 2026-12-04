# 0031: The chat session and the connection seam

Status: accepted, 2026-12-04. Milestone M4.

## Context

The components need one client copy of a session. The protocol gives events (ADR 0026) and
JSON:API resources, but no event that makes a turn, and no HTTP route for each user action.
Tests and stories must run with no server.

## Decision

- **`ChatSession`** is the client copy of one session. It keeps the session machine, one turn
  machine for each turn and one tool-call machine for each call, and the data of the turns,
  messages, tool calls and approvals. `ChatSession.for(owner, options)` stops it with its
  owner.
- **The trust boundary.** `receive(raw)` calls `parseEvent(raw, { from: 'server' })`. A
  refused event, or an event of another session, goes in `refused` and changes nothing.
- **Resources.** `upsert(resource)` and `load(document)` read session, turn, message,
  tool-call and approval resources. A resource state puts the machine in that state with
  `restore`, so a loaded history shows the right states with no replay of the events. A turn
  that the session sees first in an event goes after the last turn of the path.
- **`ChatConnection`** is the seam: `connect(sink)` gives the raw events, the resources and the
  online state to the session; `send(command)` sends a `ChatCommand` (message, edit,
  regenerate, stop, answer, mode, skill, tool-result). `FakeChatConnection` of
  `@foreman-ts/test-support` has the same shape and no Ember dependency. ADR 0033 gives the
  real connection.
- **The tree.** A thread is a tree of turns (ADR 0003). The path follows the chosen child at
  each parent, or the newest child. A new turn becomes the chosen child of its parent, so an
  edit or a regenerate shows at once. The TurnBar moves between the siblings of the last turn
  of the path that has siblings.
- **History operations.** Edit puts the composer in the `editing` state with the text of the
  last user turn; the new text is an `edit` command with the parent of that turn. Regenerate
  is a `regenerate` command with the parent of the last agent turn.
- **Turn modes.** `agentsFor(mode, selected)` gives the agents that answer: all of them, in
  order, in `round-robin`; only the first one in `strict`, `moderator` (the moderator) and
  `handoff`. The server then sends `submit`, `agentDone`, `handOff` and `acceptHandoff`.
  The client does not change the mode: it sends a `mode` command, and the machine changes when
  the server sends `setMode`.
- **Errors of commands.** A refused command goes in `commandError`, and the chat shows it. A
  refused skill change rolls back. A refused answer puts the approval machine in `failed`.
- **Personas.** `ChatPersona` (`name`, `avatar`, `accent`) is a local interface. A livery
  persona has these fields, so the livery package needs no import here.

## Consequences

The components read only the session and its machines. The coordinator can wire a livery
persona into `ChatAgent.persona` and a voice button into the `actions` block of `Composer` and
`Chat` with no change to the chat code.
