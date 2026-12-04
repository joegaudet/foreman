# Node server

`@foreman-ts/server` is the Node server. It has the JSON:API under `/foreman`, the sessions and
their machines, the Dovetail bridge, rate limits, the vault, the auth hooks, webhook tools,
client tools, hooks, OpenTelemetry and cost tracking. It uses Hono and `@hono/node-server`, and
passes the conformance suite.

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
})
const { url, close } = await listen(server, { port: 4000 })
```

`server.app` is the Hono app, and `server.fetch(request)` answers one request, so you can
mount it in another framework.

## Each request

1. The version: the `Foreman-Version` header. No common version gives 400.
2. The token: `Authorization: Bearer <token>`, through `authenticate`. 401 when it fails.
3. The rate limit of the user, of the API key, and of registry writes. 429 with
   `Retry-After`.
4. The media type: `application/vnd.api+json` (415).
5. `authorize(principal, action, resource)`. 403 when it refuses.

## Sessions and turns

- `POST /foreman/sessions` starts a session (`idle`). A `PATCH` of `mode` changes the turn mode
  of an idle session.
- `POST /foreman/turns` with `author: 'user'` adds a user turn. `POST /foreman/messages` adds
  its messages.
- `POST /foreman/turns` with `author: 'agent'` starts an agent turn. A busy session gives 409.
- `PATCH /foreman/approvals/{id}` with `answer: 'approve'` approves a tool call. Another answer
  denies it.
- `DELETE /foreman/sessions/{id}` stops the runs and deletes the records of the session.

**There is no HTTP route to stop a turn yet.** In code, `runtime.stop(sessionId)` stops the runs
of a session.

## The run of a turn

The `agents` option gives the core `Agent` of each agent resource. `loopAgents` makes a
`LoopAgent` with the provider of the agent and the secret of its `credentialRef`. The agent
gets the skill index of its enabled skills. The runtime keeps each state in the resources and
sends each machine event to the clients. An `ask` tool makes an approval resource, and the turn
waits for the answer.

`runTurn(run)` is a lower seam for a runner that is not a core `Agent`: `run.text(delta)`,
`run.callTool({ name, arguments })` and `run.addUsage(usage, costUsd)`.

## Other parts

- [Tool execution](../features/tool-execution.md): server, webhook, client and bridge tools.
- [Safety](../features/safety.md): auth, approvals, budgets, rate limits and the vault.
- [Dovetail](../features/dovetail.md): the routes under `/foreman/dovetail`.
- [Observability](../features/observability.md): spans and cost.
- Hooks: a `hook` resource names a session event (`machine`, `notification.run-done` or `*`).
  The server sends `{ hook, event }` to its URL as a signed POST.

## Not done

The server keeps its records in memory unless you give a `store`. There is no SQL record store
for the Node server in this repository. Presence has no leave event, machine state is not kept
after a restart, and there is no `budget-exceeded` 429.
