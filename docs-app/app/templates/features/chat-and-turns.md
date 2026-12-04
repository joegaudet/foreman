# Chat and turns

The chat of `@foreman-ts/ember` is turn based. A session machine holds who has the turn. Each
turn has a turn machine, and each tool call has a tool-call machine. The server is the
authority: it sends each machine event, and the client applies it.

## The session

`ChatSession` is the client copy of one session (ADR 0031). It takes a `ChatConnection`.

```ts
import { ChatSession } from '@foreman-ts/ember'

const session = ChatSession.for(this, {
  id: 'session-1',
  user: { id: 'ana', name: 'Ana' },
  connection, // ForemanFeed#connection(...), or your own ChatConnection
  agents: [
    { id: 'planner', name: 'Planner', persona: { name: 'Ada', accent: '#2563eb' } },
    { id: 'coder', name: 'Coder' },
  ],
  skills: [
    { id: 'style', name: 'House style', description: 'Our style.', pinned: true, enabled: true },
  ],
  tools: { now: () => new Date().toISOString() }, // tools that run in this client
})
```

The components read the state of the session: `session.state` (`idle`, `userTurn`,
`agentTurn`, `handoff`, `paused`, `closed`), `session.holder`, `session.path` (the turns of
the visible branch), and `turn.state` (`pending`, `streaming`, `awaitingTool`,
`awaitingHuman`, `done`, `error`, `cancelled`).

## The components

| Component     | What it does                                                       |
| ------------- | ------------------------------------------------------------------ |
| `Chat`        | The full chat. With a block, it yields each part for your layout.  |
| `Thread`      | The turns of the visible path, with markdown and gen-UI parts.     |
| `Turn`        | One turn: author, persona, status, tool calls, cost.               |
| `Composer`    | Text input, attachments and actions. Locks while an agent answers. |
| `TurnBar`     | Stop, regenerate, edit, the branch navigator, and the holder.      |
| `AgentPicker` | The agents of the next message, and the turn mode.                 |
| `SkillsPanel` | The skills, with toggles, pins and triggers.                       |
| `ToolCall`    | One tool call: arguments, state, result, trimmed output handle.    |
| `Approval`    | A human step: approve or deny, a choice, or a form.                |
| `Presence`    | The people in the session and who holds the turn.                  |

```gts
import { Chat } from '@foreman-ts/ember'

<template>
  <Chat @session={{this.session}} as |c|>
    <c.Thread />
    <c.TurnBar />
    <c.Composer />
  </Chat>
</template>
```

The package exports each component by name. There are no `Foreman::*` re-exports in the app.

## Strict turns and stop

The composer locks while an agent holds the turn (`session.agentsHoldTurn`). The stop button of
the turn bar sends the `stop` command. **The HTTP API has no stop route yet**, so the
`ForemanFeed` connection cannot stop a run on the server. The Node runtime can stop the runs of
a session in code (`runtime.stop(sessionId)`).

## Multi-agent turns

The session has a turn mode: `strict`, `round-robin`, `moderator` or `handoff` (`MODE_LABELS`
has the labels). `session.setMode(mode)` asks the server for a new mode; only an idle session
can change it. `session.selectAgents(ids)` sets the agents of the next message.

- `strict`: the first selected agent answers.
- `round-robin`: each selected agent answers, in order.
- `moderator` and `handoff`: the first agent answers, and the server can give the turn to
  another agent (`handOff`, then `acceptHandoff`).

`agentsFor(mode, selected)` gives the agents of a message. The client sends them in order.
The Node server takes one agent for each agent turn over HTTP, so a multi-agent reply is a
series of agent turns.

## Human in the loop

A tool with the policy `ask` puts the turn in `awaitingHuman`. The server makes an approval
resource, and `<Approval>` shows it:

- `approval`: approve or deny. The answer is `approve` or `deny`.
- `choice`: one of the `options`.
- `form`: one input for each name in `options`. The form uses the Marquetry Joinery `Input`,
  not Formwright yet.

`session.answer(approval, answer)` sends the answer. The approval machine shows `sending`,
then `answered`, or `failed` with the error.

## History

- `session.edit(turn)` puts a user turn in the composer. The next send makes a new branch at
  the parent of the turn.
- `session.regenerate(turn)` asks the agent of a turn for a new answer: a new branch.
- `session.selectBranch(turn)` shows another branch. The turn bar has the branch navigator.

## Offline

While the connection is closed, a new message waits in the outbox (`OutboxMachine`). It goes
when the connection opens again. Edits do not wait.

## Notifications

`<Chat>` shows the notifications of the session as toasts: `run-done`, `approval-needed` and
`error`. The default is the Joinery toaster of the app (render `<Toaster />` once). Give
`@toasts` for another sink.

## Not done

A skill toggle for one session has no server route yet, and attachments have no upload route.
