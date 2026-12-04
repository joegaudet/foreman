# @foreman-ts/server

The Node server of Foreman. It has the JSON:API of `@foreman-ts/protocol` under `/foreman`, the
sessions and their machines, the Dovetail bridge, rate limits, the secrets vault, the host auth
hooks, webhook tools and client tools. It uses Hono and `@hono/node-server`. It passes the
conformance suite (`pnpm conformance`).

```ts
import { createForemanServer, listen, Vault } from '@foreman-ts/server'

const server = createForemanServer({
  authenticate: async token => users.findByToken(token), // { id, apiKey? } or null
  authorize: async (principal, action, resource) => can(principal, action, resource),
  runTurn: run => turnRunner.run(run), // the turn runner of @foreman-ts/core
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
4. The media type: a body must be `application/vnd.api+json` (415).
5. `authorize(principal, action, resource)`: the action is `list`, `read`, `create`, `update`
   or `delete`. A refusal gives 403.

A list takes `filter[<relationship>]=<id>`, as `GET /foreman/turns?filter[session]=s1`.

### Sessions and turns

- `POST /foreman/sessions` starts the session machine (`idle`). A `PATCH` of `mode` sends
  `setMode`; only an idle session can change its mode.
- `POST /foreman/turns` with `author: 'user'` adds a user turn. Its `authorId` is the id of
  the principal. Then `POST /foreman/messages` adds the user messages to it.
- `POST /foreman/turns` with `author: 'agent'` and the agent id in `authorId` starts an agent
  turn. The session machine gives the turn to the agent (`submit`), and the run goes on in the
  background. A session that is busy gives 409.
- Only the server makes tool calls and approvals. `PATCH /foreman/approvals/{id}` with
  `answer: 'approve'` (or `true`) approves the tool call; another answer denies it.
- `DELETE /foreman/sessions/{id}` stops the runs and deletes the turns, messages, tool calls
  and approvals of the session.

## The run of a turn

`runTurn(run)` is the seam to the turn runner (ADR 0027). The `TurnRun` has the session, the
turn, the agent, the history, the tools of the agent and an `AbortSignal`. It has three
methods:

- `text(delta)`: streams text into the assistant message (a `token.delta` event).
- `callTool({ name, arguments })`: the tool router. The approval policy of the tool chooses
  `run` (auto), `requestApproval` (ask) or `deny` (deny). Then the tool runs in the server
  (`tools`), at a webhook (a signed POST), or in a client over Dovetail (`client` and
  `bridge`). It gives `{ ok, result }` or `{ ok: false, error }`.
- `addUsage(usage, costUsd)`: adds token counts and cost to the turn.

The server sends each machine event (session, turn and tool call) to the clients. The run ends
with `finish` and a `run-done` notification, with `fail` and an `error` notification, or with
`cancel` after `runtime.stop(sessionId)`.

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

For WebSocket, give `listen` a `ws` server: `listen(server, { websocket: new
WebSocketServer({ noServer: true }) })`. Without it, clients use SSE.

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
