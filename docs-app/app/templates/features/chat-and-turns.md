# Chat and turns

The chat of `@foreman-ts/ember` is turn based. A session machine holds who has the turn. Each
turn has a turn machine, and each tool call has a tool-call machine. The server is the
authority: it sends each machine event, and the client applies it.

## The connection

A `ChatConnection` carries the events and the resources to the session, and sends the commands
of the user.

| Connection                 | Use                                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `feed.connection(options)` | A server: Dovetail for the events, HTTP for the commands. See [Dovetail](dovetail.md). |
| `LocalConnection`          | No server: the agent runs in the page (decision 4, ADR 0143).                          |
| `FakeChatConnection`       | Tests and stories. See [testing](../testing/index.md).                                 |

```ts
import { LocalConnection } from '@foreman-ts/ember'

const connection = new LocalConnection({
  session: 'session-1',
  user: 'ana',
  agent: 'planner',
  agentFor: () => agent, // the core Agent that answers, for example a LoopAgent
})
```

`LocalConnection` keeps no state on a server, so a new page starts a new session. It does
multi-agent turns, the turn mode, edit, regenerate, form steps and all message parts (ADR
0183). `agentFor(text, agentId)` gives the agent of each agent turn. It refuses `skill` and
`tool-result`, and `session.commandError` holds the message.

A file of a message becomes a `file` part with the `url` of the attachment. No upload occurs.
An approval answer other than `approve` denies the call, with the answer as the reason. An
object answers a form.

## The session

`ChatSession` is the client copy of one session (ADR 0031).

```ts
import { ChatSession } from '@foreman-ts/ember'

const session = ChatSession.for(this, {
  id: 'session-1',
  user: { id: 'ana', name: 'Ana' },
  connection, // a ChatConnection (see the table)
  agents: [
    { id: 'planner', name: 'Planner', persona: { name: 'Ada', accent: '#2563eb' } },
    { id: 'coder', name: 'Coder' },
  ],
  skills: [{ id: 'style', name: 'Style', description: 'Ours.', pinned: true, enabled: true }],
  tools: { now: () => new Date().toISOString() }, // tools that run in this client
})
```

The components read the state of the session: `session.state` (`idle`, `userTurn`,
`agentTurn`, `handoff`, `paused`, `closed`), `session.holder`, `session.path` (the turns of
the visible branch), and `turn.state` (`pending`, `streaming`, `awaitingTool`,
`awaitingHuman`, `done`, `error`, `cancelled`).

## The components

| Component     | What it does                                                                |
| ------------- | --------------------------------------------------------------------------- |
| `Chat`        | The full chat. With a block, it yields each part for your layout.           |
| `Thread`      | The turns of the visible path, with markdown and gen-UI parts.              |
| `Turn`        | One turn: author, persona, status, tool calls, cost.                        |
| `Composer`    | Text input, attachments and actions. Locks while an agent answers.          |
| `TurnBar`     | Stop, regenerate, edit, the branch navigator, the holder, the session cost. |
| `AgentPicker` | The agents of the next message, and the turn mode.                          |
| `SkillsPanel` | The skills, with toggles, pins and triggers.                                |
| `ToolCall`    | One tool call: arguments, state, result, trimmed output handle.             |
| `Approval`    | A human step: approve or deny, a choice, or a form.                         |
| `Presence`    | The people in the session and who holds the turn.                           |

```gts
import { Chat } from '@foreman-ts/ember'

const ChatPage = <template>
  <Chat @session={{session}} as |c|>
    <c.Thread />
    {{#if c.commandError}}
      <p role='alert'>{{c.commandError}}</p>
    {{/if}}
    <c.TurnBar />
    <c.Composer />
  </Chat>
</template>
```

The block also yields `commandError` (a refused command) and `streamError` (an error of the
event stream), so your layout shows them (ADR 0188). `<Chat>` with no block shows them.

The package exports each component by name. There are no `Foreman::*` re-exports in the app.

## Strict turns and stop

The composer locks while an agent holds the turn (`session.agentsHoldTurn`). The stop button
of the turn bar calls `session.stopAgents()`. It names the agent turn that runs, and the
connection sends `POST /foreman/turns/{id}/stop` (ADR 0101, ADR 0140). The turn and its running
tool calls go to `cancelled`, and the session goes to `idle`.

## Multi-agent turns

The session has a turn mode: `strict`, `round-robin`, `moderator` or `handoff` (`MODE_LABELS`
has the labels). `session.setMode(mode)` asks the server for a new mode. Only an idle session
can change it. `session.selectAgents(ids)` sets the agents of the next message.

| Mode                      | Who answers                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| `strict`                  | The first selected agent.                                                                         |
| `round-robin`             | Each selected agent, in order.                                                                    |
| `moderator` and `handoff` | The first agent. The server can give the turn to another agent (`handOff`, then `acceptHandoff`). |

`agentsFor(mode, selected)` gives the agents of a message. With two agents or more, the
connection sends one `POST /foreman/turns` with the `agents` relationship in order and the
`mode` (ADR 0122, ADR 0140). The server makes one agent turn for each agent, and each turn has
the turn before it as `parent`. A stop ends the queue. A new turn while an agent holds the turn
gets 409 `session-busy`.

## Attachments

The composer keeps the `File` of each attachment. When the message goes, the connection makes an
`attachment` resource and sends the bytes to `POST /foreman/attachments/{id}/content`. The `file`
part of the message gets the `url` of the server (ADR 0120, ADR 0140). The Node server
refuses a file above `maxAttachmentBytes` (default 10 MiB) with 422.

## Skills of a session

A toggle in the `SkillsPanel` calls `session.toggleSkill(id, enabled)`. The session keeps the
names in `session.sessionSkills` (`{ enabled, disabled }`), and the connection sends a PATCH of
`session.skills` (ADR 0141). A pinned skill stays on. When the server refuses the change, the
toggle goes back.

## Cost

`session.costUsd` and `session.usage` come from the session resource. The turn bar shows them,
for example `Session: $0.04, 18,200 in, 2,150 out`. Each turn shows its own cost.

## Human in the loop

A tool with the policy `ask` puts the turn in `awaitingHuman`. The server makes an approval
resource, and `<Approval>` shows it:

| Kind       | What the person does                                | The answer          |
| ---------- | --------------------------------------------------- | ------------------- |
| `approval` | Approve or deny.                                    | `approve` or `deny` |
| `choice`   | Select one of the `options`.                        | The option          |
| `form`     | Fill one required field for each name in `options`. | `{ name: value }`   |

A form step is a Formwright form, rendered with Marquetry (ADR 0147). A submit with an empty
field shows the errors and sends nothing.

`session.answer(approval, answer)` sends the answer. The approval machine shows `sending`,
then `answered`, or `failed` with the error.

An agent can also ask for a form: `AgentTurn.askForm` sends the `form` agent event, and the
`form` function of the run options gives the answer (ADR 0158). The AG-UI and MCP adapters use
it for interrupts and elicitations. See [AG-UI](../agents/ag-ui.md) and
[MCP](../agents/mcp.md).

## History

| Call                         | What it does                                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `session.edit(turn)`         | Puts a user turn in the composer. The next send makes a new user turn at the parent of the turn: a new branch. |
| `session.regenerate(turn)`   | Asks the agent of a turn for a new answer at the parent of the turn: a new branch.                             |
| `session.selectBranch(turn)` | Shows another branch. The turn bar has the branch navigator.                                                   |

## Message parts

The thread shows the `text`, `ui`, `file`, `thinking` and `tool-result` parts, and the tool
calls of the turn. A `thinking` part is collapsed. A `tool-result` part shows only when the turn
has no tool call with that id (ADR 0185). See [generative UI](generative-ui.md).

## Offline

While the connection is closed, a new message waits in the outbox (`OutboxMachine`). It goes
when the connection opens again, with its attachments: the connection uploads them then (ADR
0186). Edits do not wait.

## Notifications

`<Chat>` shows the notifications of the session as toasts: `run-done`, `approval-needed` and
`error`. The default is the Joinery toaster of the app (render `<Toaster />` once). Give
`@toasts` for another sink.

## Not done

The Node server does not make an approval from the `form` agent event yet. So a form from an
AG-UI interrupt or an MCP elicitation reaches `<Approval>` only when the host makes the
approval resource.

`LocalConnection` does not upload files, turn skills on or off, or run tools of the client.
