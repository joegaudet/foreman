# @foreman-ts/server

The Node server of Foreman. It has the JSON:API of `@foreman-ts/protocol` under `/foreman`, the
sessions and their machines, the Dovetail bridge, rate limits, the secrets vault, the host auth
hooks, webhook tools and client tools. It uses Hono and `@hono/node-server`. It passes the
conformance suite (`pnpm conformance`).

```ts
import { createForemanServer, listen, loopAgents, Vault } from '@foreman-ts/server'

const server = createForemanServer({
  authenticate: async token => users.findByToken(token), // { id, apiKey? } or null
  authorize: async (principal, action, resource) => can(principal, action, resource),
  agents: loopAgents({ vault, createProvider }), // the turn runner of @foreman-ts/core
  tools: { add: ({ a, b }) => Number(a) + Number(b) },
  vault: new Vault({ key: hostKey }), // 32 bytes
  webhooks: { allow: ['tools.example.com'], secretRef: 'vault:webhook-secret' },
})
const { url, close } = await listen(server, { port: 4000 })
```

## The HTTP API

Each resource of `docs/protocol.md` has a collection path and an item path. Each request goes
through these steps, in order:

1. The version: the `Foreman-Version` header. No common version gives 400.
2. The token: `Authorization: Bearer <token>`, through `authenticate`. No token or a refused
   token gives 401. Only `GET /foreman/version` needs no token.
3. The rate limit: the buckets of the user, of the API key, and of registry writes. An empty
   bucket gives 429 with `Retry-After`.
4. The media type: a body must be `application/vnd.api+json` (415). The stop route and the
   content routes of attachments take no JSON:API body.
5. `authorize(principal, action, resource)`: the action is `list`, `read`, `create`, `update`
   or `delete`. A refusal gives 403.

A list takes `filter[<relationship>]=<id>`, as `GET /foreman/turns?filter[session]=s1`. It
also takes `page[size]` (1 to 1000; else 400 `bad-request` with the source
`{ "parameter": "page[size]" }`) and `page[after]` (the id of the last record of the page
before). When more records exist, the answer has `links.next`, with the filters and the page
parameters. A list with no page parameters has each resource (ADR 0132, ADR 0196).

### Sessions and turns

- `POST /foreman/sessions` starts the session machine (`idle`). A `PATCH` of `mode` sends
  `setMode`; only an idle session can change its mode.
- `POST /foreman/turns` with `author: 'user'` adds a user turn. Its `authorId` is the id of
  the principal. Then `POST /foreman/messages` adds the user messages to it.
- `POST /foreman/turns` with `author: 'agent'` and the agent id in `authorId` starts an agent
  turn. The session machine gives the turn to the agent (`submit`), and the run goes on in the
  background. A new turn while an agent holds the turn gives 409 `session-busy`. A spent
  budget of the session gives 429 `budget-exceeded`, with no `Retry-After` (ADR 0121).
- A multi-agent turn has the relationship `agents` and the attribute `mode`. `authorId` is the
  first agent. The server makes the next turn for each agent, with `parent` (ADR 0122).
- `POST /foreman/turns/{id}/stop` cancels the turn and its running tool calls. The session
  goes idle. A turn that has ended does not change.
- `GET /foreman/whoami` gives the principal of the token.
- `POST /foreman/attachments` makes an attachment. `POST /foreman/attachments/{id}/content`
  takes its bytes (once, up to `maxAttachmentBytes`), and `GET` on the same path gives them
  (ADR 0120). The `attachments` option is the store of the bytes.
- A session has `skills` (`enabled` and `disabled` skill names), and the sums `usage` and
  `costUsd` of its turns. A turn has `startedAt` and `endedAt`.
- Only the server makes tool calls and approvals. `PATCH /foreman/approvals/{id}` with
  `answer: 'approve'` (or `true`) approves the tool call; another answer denies it. The server
  then sends `tool.resume`, and the run that waits for the approval goes on.
- The `snapshots` option keeps the snapshot of each machine (ADR 0124). After a restart, the
  server restores the machines. An approval answer for a turn of the old process runs the tool
  call, then ends the turn with an error. A stop cancels such a turn.
- `DELETE /foreman/sessions/{id}` stops the runs and deletes the turns, messages, tool calls
  and approvals of the session.

## The run of a turn

The `agents` option runs each agent turn on the turn runner of `@foreman-ts/core` (ADR 0027).
It gives the core `Agent` of an agent resource. An agent with `perSession: true` (as an `AcpAgent`
with `keepSession`) serves all the turns of one session: the factory runs one time for each
session, and the server calls `close()` of the agent when the session is deleted or at
`close()` of the server (ADR 0195). A tool call of the `runTurn` seam gets the argument check
of ADR 0110 before its approval (ADR 0193). `loopAgents` makes a `LoopAgent` with the
provider of the agent and the secret of its `credentialRef`:

```ts
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'

const server = createForemanServer({
  authenticate,
  vault,
  agents: loopAgents({
    vault,
    createProvider: ({ provider, secret }) => new AnthropicProvider({ apiKey: secret ?? '' }),
    config: () => ({ budgets: [new Budget({ maxSteps: 20 })] }),
  }),
})
```

The LoopAgent gets the skill index: the enabled skills that the agent names, or each enabled
skill when it names none (`skillIndex`). The `skills` lists of the session add and remove
skills by name. The LoopAgent also gets the `load_skill` tool, which gives the full text of a
skill of that index.

With the `memory` option (a `MemoryStore`), the runtime wraps each core `Agent` with
`withMemory`, in the scope `{ session, user }` (ADR 0125), and adds the `recall` and
`remember` tools in the same scope. An agent with `config.memory: false` has no memory. The
store has its embedder: for the embeddings of a provider with `embed` (OpenAI, Ollama), make
the store with `providerEmbedder({ provider, model, dimensions })` of `@foreman-ts/memory`. The core drives the turn machine and the tool-call
machines. The runtime keeps each state in
the resources and sends each machine event to the clients. The tools of the agent come from
the registry: each one runs in the server (`tools`), at a webhook, or in a client over
Dovetail. An `ask` tool makes an approval resource, and the turn waits for its answer. The
messages of the core become message resources with `storedMessage` (the tool results are
`tool` messages of `tool-result` parts, and the thinking parts keep their signature). The
model gets the earlier turns with `modelHistory`: the text, the signed thinking, and each tool
call with its result. The tool calls come from the store, so this works after a restart too.

`runTurn(run)` is the lower seam, for a runner that is not a core `Agent`. The `TurnRun` has
the session, the turn, the agent, the history, the tools of the agent and an `AbortSignal`,
and these methods:

- `text(delta)`: streams text into the assistant message (a `token.delta` event).
- `thinking(text, signature)`: adds a `thinking` part before the text of the message.
- `callTool({ name, arguments })`: the tool router of the server. The approval policy of the
  tool chooses `run` (auto), `requestApproval` (ask) or `deny` (deny). It gives `{ ok, result }`
  or `{ ok: false, error }`.
- `addUsage(usage, costUsd)`: adds token counts and cost to the turn.

The run ends with `finish` and a `run-done` notification, with `fail` and an `error`
notification, or with `cancel` after `runtime.stop(sessionId)` or a stop of the turn.

`conformanceAgents` runs the scripted agents of the conformance suite (ADR 0103): give it as
`agents` to serve `pnpm test:live:conformance`.

## Cost tracking

The server adds the usage and the cost of each model request to the turn resource (`usage`
and `costUsd`) and to `server.costs`, a `CostTracker` (ADR 0066). It has the totals of each
session, user, agent and turn, and of the server:

```ts
server.costs.session(sessionId) // { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, costUsd, requests }
server.costs.user(principal.id) // the principal that started the agent turns
server.costs.agent(agentId)
server.costs.total()
```

The totals stay in memory. Give your own tracker with `onCost` to keep each entry in your
database: `createForemanServer({ costs: new CostTracker({ onCost: entry => save(entry) }) })`.
The delete of a session forgets its session and turn totals; the user and agent totals stay.

A `LoopAgent` gets the cost from its `price`, or from `MODEL_PRICES` of `@foreman-ts/core`. In
the `runTurn` seam, `addUsage(usage)` with no cost uses the `prices` option of the server
(default `MODEL_PRICES`) and the `model` of the agent resource.

## OpenTelemetry

The server makes spans with `@opentelemetry/api` (ADR 0065). Give `tracer`, or register an
OpenTelemetry SDK: the default is the global tracer `@foreman-ts/server`, which does nothing
with no SDK.

- `<method> <route>` (kind `server`), for each request of the JSON:API, as
  `GET /foreman/sessions/{id}`: `http.request.method`, `http.route`, `url.path`,
  `http.response.status_code`, `foreman.resource.type`, and `error.type` for a 5xx answer.
- `invoke_agent <agent>` (kind `internal`), for each agent turn: `gen_ai.operation.name`,
  `gen_ai.agent.name`, `gen_ai.agent.id`, `gen_ai.conversation.id` (the session),
  `gen_ai.request.model`, `foreman.turn.id`, and at the end `foreman.turn.state`, the token
  totals (`gen_ai.usage.*`) and `foreman.cost_usd`. A failed turn has the status `ERROR`.
- `chat <model>` and `execute_tool <tool>`, children of `invoke_agent`: the core turn runner
  makes them (see the README of `@foreman-ts/core`), with `gen_ai.conversation.id`. In the
  `runTurn` seam, the server makes the `execute_tool` span, with `foreman.tool.execution`.

The trace context (ADR 0198):

- The span of a request is a child of the span in the W3C `traceparent` header. When the host
  has an active span, that span stays the parent.
- The `invoke_agent` span of the turn that `POST /foreman/turns` starts is a child of the span
  of that request. The run goes on after the answer, so the child ends after its parent. In a
  multi-agent turn, the turn of each next agent starts later: its span starts a new trace and
  has a link to the span of the request.
- The `invoke_agent`, `chat` and `execute_tool` spans are the active span while their work
  runs. So the span of an outgoing `fetch` (a model provider, a webhook, an MCP server) is a
  child of the `chat` or `execute_tool` span.

The header needs a propagator and the active span needs a context manager. An OpenTelemetry SDK
registers the two (`NodeTracerProvider#register()` or `NodeSDK`). The `fetch` spans need an
instrumentation of `fetch` in the host. A host that starts a turn with
`runtime.startAgentTurn` gives `parent` (a `Context`) or `link` (a `SpanContext`).

## The Dovetail bridge

The Dovetail routes are under `/foreman/dovetail` (`/ws` and `/sse`). A client sends the same
token in the Dovetail `hello`, and joins the room `session:<id>`. The `authorize` hook decides
each join (`join`) and each write (`send`). (ADR 0026.)

- A server event is a resource of the type `foreman-event` in the store feed of the room. Its
  attribute `event` is the session event. The changed sessions, turns, messages, tool calls
  and approvals go in the same feed, so WarpDrive gets them.
- A client sends a `tool.result` as a Dovetail write of a `foreman-event` resource. The bridge
  checks it with `parseEvent` (from the client), and refuses an event that is not a
  `tool.result` of the session of the room, or that no tool call waits for.

Presence (ADR 0126): the server sends a `presence` event when a user joins or leaves the room
of a session. A `leave`, a close, or no frame for `presenceTimeoutMs` (default 60 s, two
heartbeats of the Dovetail client) takes a connection out.

`listen` makes a `ws` server for the WebSocket route, and closes it at `close()`. To use your
own, give it: `listen(server, { websocket: new WebSocketServer({ noServer: true }) })`.

## The vault

`new Vault({ key })` encrypts each secret with AES-256-GCM, with its own data key. The host key
(32 bytes) or the KMS hook of the host (`kms: { wrap, unwrap }`) wraps the data key. The name
of the secret is the additional data, so a sealed value does not open under another name.
`resolve('vault:<name>')` and `resolve('env:<NAME>')` give the secret of a credential
reference. The API never sends a secret.

## Rate limits

`RateLimiter` has token buckets per user, per API key, and for registry writes (stricter).
`limitsFor(principal)` gives other limits to one principal. `RateLimitStore` is the store
interface; `MemoryRateLimitStore` is for one process.

## Webhooks

`callWebhook` sends a POST with a `Foreman-Signature: t=<seconds>,v1=<HMAC-SHA256>` header. It
sends no request to a host that is not on the allow list, needs `https:` (unless `allowHttp`),
does not follow a redirect, and limits the size of the answer. A receiver checks the signature
with `verifyWebhookSignature(secret, header, body)`.

## Hooks

A `hook` resource of the registry names a session event: its type (`machine`), its type and
kind (`notification.run-done`), or `*`. For each event that an enabled hook names, the server
sends `{ hook, event }` to the URL of the hook as a signed POST, with the `webhooks` settings
of the server. A failed call goes to `onError`.
