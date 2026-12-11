# Node server

`@foreman-ts/server` is the Node server. It has the JSON:API under `/foreman`, the sessions and
their machines, the Dovetail bridge, rate limits, the vault, the auth hooks, webhook tools,
client tools, hooks, memory, OpenTelemetry and cost totals. It uses Hono and
`@hono/node-server`, and passes the conformance suite.

```ts
import { createForemanServer, listen, loopAgents, Vault } from '@foreman-ts/server'
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'
import { Budget } from '@foreman-ts/core'

const vault = new Vault({ key: hostKey }) // 32 bytes
const server = createForemanServer({
  authenticate: async token => users.findByToken(token), // { id, apiKey? } or null
  authorize: async (principal, action, resource) => can(principal, action, resource),
  vault,
  agents: loopAgents({
    vault,
    createProvider: ({ secret }) => new AnthropicProvider({ apiKey: secret ?? '' }),
    config: () => ({ budgets: [new Budget({ maxSteps: 20 })] }),
  }),
  tools: { add: ({ a, b }) => Number(a) + Number(b) },
  webhooks: { allow: ['tools.example.com'], secretRef: 'vault:webhook-secret' },
  memory: memories, // a MemoryStore of @foreman-ts/memory
  snapshots, // a durable SnapshotStore
})
const { url, close } = await listen(server, { port: 4000 })
```

`listen()` serves the HTTP API and the Dovetail routes. With no `websocket` option, it makes its
own `ws` server for the Dovetail WebSocket route, and closes it at `close()`. `server.app` is
the Hono app, and `server.fetch(request)` answers one request, so you can mount it in another
framework.

## The stores and limits

| Option               | Default      | What it does                                                                                     |
| -------------------- | ------------ | ------------------------------------------------------------------------------------------------ |
| `store`              | Memory       | The record store of the resources.                                                               |
| `snapshots`          | Memory       | A `SnapshotStore` (`get`, `put`, `delete`) for the snapshots of the machines. See "A restart".   |
| `attachments`        | Memory       | An `AttachmentStore` (`get`, `put`, `delete`) for the bytes of the attachments.                  |
| `maxAttachmentBytes` | 10 MiB       | The largest attachment. A larger upload gets 422.                                                |
| `memory`             | None         | A `MemoryStore`. Each core `Agent` recalls and remembers in the scope `{ session, user }`.       |
| `presenceTimeoutMs`  | 60000        | A Dovetail connection with no frame for this time leaves its sessions, and the server closes it. |
| `rateLimits`         | The defaults | A `RateLimiter`, or its options. See [safety](../features/safety.md).                            |

A host with more than one process must give shared stores. An agent with `config.memory: false`
has no memory. The `runTurn` seam gets no memory.

## Each request

1. The version: the `Foreman-Version` header. No common version gives 400.
2. The token: `Authorization: Bearer <token>`, through `authenticate`. 401 when it fails.
3. The rate limit of the user, of the API key, and of registry writes. 429 with
   `Retry-After`.
4. The media type: `application/vnd.api+json` (415). The stop route and the content routes
   take any body.
5. `authorize(principal, action, resource)`. 403 when it refuses. A stop and an upload are
   `update`, and a read of the content is `read`.

## Sessions and turns

| Request                                   | What it does                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `POST /foreman/sessions`                  | Starts a session (`idle`). A `PATCH` of `mode` changes the mode of an idle session.             |
| `POST /foreman/turns` (`author: 'user'`)  | Adds a user turn. `POST /foreman/messages` adds its messages.                                   |
| `POST /foreman/turns` (`author: 'agent'`) | Starts an agent turn.                                                                           |
| `POST /foreman/turns/{id}/stop`           | Cancels the turn and its running tool calls. The session goes `idle`.                           |
| `PATCH /foreman/approvals/{id}`           | `answer: 'approve'` approves the tool call. Another answer denies it.                           |
| `GET /foreman/whoami`                     | Gives the principal of the token.                                                               |
| `POST /foreman/attachments/{id}/content`  | Takes the bytes of an attachment, one time (a second upload gets 409). A `GET` gives the bytes. |
| `DELETE /foreman/sessions/{id}`           | Stops the runs, and deletes the records of the session and the bytes of its attachments.        |

A multi-agent turn has the relationship `agents` (in order) and the attribute `mode`. Its
`authorId` must be the first agent. When a turn ends, the server makes the turn of the next
agent, with the turn before it as `parent`. A stop ends the queue.

`session.skills` has two lists of skill names, `enabled` and `disabled`. They add skills to the
agents of that session, or remove skills from them.

A new turn can get one of these errors:

| Error                 | When                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------- |
| 409 `session-busy`    | An agent holds the turn of the session. This applies to user turns too.                 |
| 429 `budget-exceeded` | An agent turn, and the budget of the session is spent. The answer has no `Retry-After`. |

Each model request adds its tokens, its cost and one step to `used` of the session budget.

## The run of a turn

The `agents` option gives the core `Agent` of each agent resource. `loopAgents` makes a
`LoopAgent` with the provider of the agent and the secret of its `credentialRef`. The agent
gets the skill index of its enabled skills. The runtime keeps each state in the resources and
sends each machine event to the clients. An `ask` tool makes an approval resource, and the turn
waits for the answer. The approval answer sends the session event `tool.resume`, and the run
that waits for it goes on.

`runTurn(run)` is a lower seam for a runner that is not a core `Agent`: `run.text(delta)`,
`run.thinking(text, signature)`, `run.callTool({ name, arguments })` and
`run.addUsage(usage, costUsd)`. In code, `runtime.stop(sessionId)` stops the runs of a session.

## A restart

The runtime keeps the snapshot of each machine in `snapshots` after each event. A new process
restores the machines of a session from the store the first time that it needs them.

After a restart, no run waits for an approval of an old turn. The answer then runs the tool call
(or denies it), and keeps the result. The turn fails with a message that tells the user to start
a new turn. A stop of an old turn cancels it. A tool call of a core `Agent` has no snapshot, so
an answer for it changes only the approval.

## Presence

The bridge reads the frames of each Dovetail connection. A join puts the user in the room of the
session. A leave, a close, or `presenceTimeoutMs` with no frame takes the connection out. The
server sends `presence` when the set of users of a room changes. Agents are not members:
`holder` is the agent or the user that holds the turn.

## Other parts

- [Tool execution](../features/tool-execution.md): server, webhook, client and bridge tools.
- [Safety](../features/safety.md): auth, approvals, budgets, rate limits and the vault.
- [Dovetail](../features/dovetail.md): the routes under `/foreman/dovetail`.
- [Observability](../features/observability.md): spans and cost. The `invoke_agent` span of a
  turn is a child of the span of its `POST /foreman/turns` request, in the trace of the
  `traceparent` header.
- Hooks: a `hook` resource names a session event (`machine`, `notification.run-done` or `*`).
  The server sends `{ hook, event }` to its URL as a signed POST.

## Not done

There is no SQL record store for the Node server in this repository. Lists have no
`page[size]` and `page[after]` on the Node server. After a restart, the model run of an old turn
does not go on.
