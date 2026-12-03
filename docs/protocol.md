# The Foreman protocol

`@foreman-ts/protocol` is the source of this file. The Node server, the Rails gem, the FastAPI
package and the clients use the same protocol. The conformance suite (`@foreman-ts/conformance`)
checks each server against it.

The protocol has two channels:

- **HTTP.** JSON:API resources under `/foreman`. `openapiDocument()` gives the OpenAPI 3.1
  document. `packages/protocol/json/openapi.json` is a copy for Ruby, Python and other tools.
- **Dovetail.** The session events go over Dovetail, in the room of the session (ADR 0010).

## 1. The JSON:API resources

Each body has the media type `application/vnd.api+json`. Each resource has a collection path
and an item path:

| Method | Path                     | Answer                |
| ------ | ------------------------ | --------------------- |
| GET    | `/foreman/<plural>`      | 200, a list           |
| POST   | `/foreman/<plural>`      | 201, the new resource |
| GET    | `/foreman/<plural>/{id}` | 200, the resource     |
| PATCH  | `/foreman/<plural>/{id}` | 200, the resource     |
| DELETE | `/foreman/<plural>/{id}` | 204, no body          |

| Type         | Plural        | Attributes                                                                                    | Relationships                                    |
| ------------ | ------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `session`    | `sessions`    | `title`, `mode`, `state`\*, `createdAt`\*, `updatedAt`\*                                      | `agents`, `turns`\*, `livery`, `budget`          |
| `turn`       | `turns`       | `state`\*, `author`, `authorId`, `humanKind`\*, `usage`\*, `costUsd`\*, `createdAt`\*         | `session`, `parent`, `messages`\*, `toolCalls`\* |
| `message`    | `messages`    | `role`, `parts`, `createdAt`\*                                                                | `turn`                                           |
| `tool-call`  | `tool-calls`  | `name`, `arguments`, `state`\*, `result`\*, `error`\*, `trimmed`\*, `outputHandle`\*          | `turn`, `tool`                                   |
| `tool`       | `tools`       | `name`, `description`, `inputSchema`, `execution`, `approval`, `webhookUrl`                   |                                                  |
| `rule`       | `rules`       | `name`, `body`, `triggers`                                                                    |                                                  |
| `skill`      | `skills`      | `name`, `description`, `body`, `version`\*, `tools`, `triggers`, `pinned`, `enabled`          | `livery`                                         |
| `agent`      | `agents`      | `name`, `kind`, `model`, `instructions`, `config`                                             | `provider`, `skills`, `tools`                    |
| `provider`   | `providers`   | `name`, `kind`, `baseUrl`, `credentialRef`                                                    |                                                  |
| `mcp-server` | `mcp-servers` | `name`, `transport`, `url`, `command`, `args`                                                 |                                                  |
| `hook`       | `hooks`       | `name`, `event`, `url`, `enabled`                                                             |                                                  |
| `livery`     | `liveries`    | `name`, `document`                                                                            |                                                  |
| `approval`   | `approvals`   | `kind`\*, `state`\*, `prompt`\*, `options`\*, `answer`                                        | `turn`\*, `toolCall`\*                           |
| `budget`     | `budgets`     | `scope`, `maxInputTokens`, `maxOutputTokens`, `maxCostUsd`, `maxSteps`, `timeoutMs`, `used`\* |                                                  |

\* Read-only: only the server sets it. A create or an update that sets it gets 422.

- A `provider` holds `credentialRef`, the name of the secret in the vault. The API never
  sends or accepts the secret itself (ADR 0009).
- History operations (edit, regenerate, branch) make a new `turn` with a `parent` (ADR 0003).
- The `document` of a `livery` follows the livery JSON Schema. The skill JSON Schema checks the
  frontmatter of a `SKILL.md` file. Both are in `packages/protocol/json/`.
- `RESOURCES` in `@foreman-ts/protocol` has the JSON Schema of each attribute. The TypeScript
  types (`SessionResource` and the others) come from the same definitions.

## 2. The session events over Dovetail

Each event has the fields `v` (1), `session` (the session id), `seq` (the order of the event,
from 0) and `at` (an ISO 8601 time), and a `type`:

| Type           | Sender | Fields                                                                                  |
| -------------- | ------ | --------------------------------------------------------------------------------------- |
| `token.delta`  | server | `turn`, `message`, `text`: text that the model streams into a message.                  |
| `machine`      | server | `machine` (`session`, `turn`, `tool-call`), `id`, `event`, `args`: a machine event.     |
| `tool.call`    | server | `toolCall`, `turn`, `name`, `arguments`: the server asks a client to run a tool.        |
| `tool.result`  | client | `toolCall`, `ok`, then `result` or `error` (`message`, `code`): the result of the tool. |
| `presence`     | server | `members` (`id`, `kind`: `user` or `agent`, `name`), `holder`: who holds the turn.      |
| `notification` | server | `kind` (`run-done`, `approval-needed`, `error`), `title`, `turn`, `toolCall`.           |
| `error`        | server | `code`, `message`: an error of the stream.                                              |

The machine events are the events of ADR 0003. The server is the authority: it sends each
event, and each client applies it to its copy of the machine (`applyMachineEvent` in
`@foreman-ts/machines`).

| Machine     | States                                                                                  | Events (arguments)                                                                                                                              |
| ----------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `session`   | `idle`, `userTurn`, `agentTurn`, `handoff`, `paused`, `closed`                          | `claim(user)`, `release`, `submit(agents)`, `handOff(agent)`, `acceptHandoff`, `agentDone`, `stop`, `pause`, `resume`, `setMode(mode)`, `close` |
| `turn`      | `pending`, `streaming`, `awaitingTool`, `awaitingHuman`, `done`, `error`, `cancelled`   | `stream`, `requestTool(toolCall)`, `receiveToolResult(toolCall)`, `requestHuman(kind)`, `answerHuman`, `finish`, `fail(message)`, `cancel`      |
| `tool-call` | `proposed`, `awaitingApproval`, `running`, `succeeded`, `failed`, `denied`, `cancelled` | `requestApproval`, `approve`, `deny(reason?)`, `run`, `succeed`, `fail(message)`, `cancel`                                                      |

The turn modes are `strict`, `round-robin`, `moderator` and `handoff`. The kinds of a human
step are `approval`, `form` and `choice`.

`parseEvent(input, { from })` is the trust boundary (ADR 0009). Each server, client and
transport calls it on each event that arrives. It accepts JSON text or a parsed value, and it
returns a new event with only the fields of the protocol, or the first problem with its path
(`members[0].kind`). It checks:

- the type and the side: a client can send only `tool.result`;
- each field, and the name and the arguments of each machine event;
- that each value is JSON data, with no inherited field;
- the limits: 1 MiB for an event, 32 levels of nesting, 256 characters for a name.

## 3. Version negotiation and errors

The protocol version is 1. A client sends the versions that it supports in the
`Foreman-Version` header (`2, 1`). The server uses the highest version that both sides support
(`negotiateVersion`). With no common version, the server answers 400 with the code
`unsupported-version`. `GET /foreman/version` gives `{ "versions": [1] }` and needs no token.

Each error is a JSON:API error document (`errorDocument`):

```json
{
  "errors": [
    {
      "status": "422",
      "code": "invalid",
      "title": "Invalid",
      "detail": "…",
      "source": { "pointer": "/data/attributes/mode" }
    }
  ]
}
```

| Code                     | Status | When                                                       |
| ------------------------ | ------ | ---------------------------------------------------------- |
| `bad-request`            | 400    | The request is not valid JSON:API.                         |
| `unsupported-version`    | 400    | No version is common to the client and the server.         |
| `unauthenticated`        | 401    | The request has no token, or the server refuses the token. |
| `forbidden`              | 403    | The `authorize` hook refuses the request.                  |
| `not-found`              | 404    | No resource has this id.                                   |
| `conflict`               | 409    | A resource with this id or name exists.                    |
| `unsupported-media-type` | 415    | The body is not `application/vnd.api+json`.                |
| `invalid`                | 422    | An attribute is not valid, or is read-only.                |
| `rate-limited`           | 429    | The token bucket of the user or of the API key is empty.   |
| `budget-exceeded`        | 429    | The budget of the session or of the user is spent.         |

A 429 answer has a `Retry-After` header with the number of seconds to wait (ADR 0009).

## 4. Auth

- **HTTP.** Each request has `Authorization: Bearer <token>`. In the browser, the host hook
  `getToken()` gives the token. Only `GET /foreman/version` needs no token.
- **Dovetail.** The client gives the same token when it connects (the Dovetail `hello`). The
  server refuses a connection with no valid token.
- **Authorize.** After the server knows the principal, it calls the host hook
  `authorize(principal, action, resource)` for each request and each event. A refusal is 403
  (`forbidden`) on HTTP. The optional Benchdog adapter implements the hook
  (`@foreman-ts/authz-benchdog`).

## 5. The conformance cases

The cases are JSON files in `packages/conformance/cases/`. The Node, Ruby and Python runners
read the same files (`packages/conformance/README.md` has the format). The server under test
accepts the token `conformance`, refuses `conformance-invalid`, and gives 429 to each request
with the token `conformance-limited`.

| Part                  | Cases                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Resources          | `session-create`, `session-delete`, `session-invalid`, `session-not-found`, `session-read-only`, `provider-no-secret`, `tool-update` |
| 2. Session events     | `fixtures/events.json`: the valid and invalid events that `parseEvent` of each language must accept or refuse.                       |
| 3. Version and errors | `version`, `version-unsupported`, `media-type`, `rate-limited`, and the error bodies of the other cases.                             |
| 4. Auth               | `auth-missing`, `auth-invalid`                                                                                                       |

`fixtures/matcher.json` checks that the matchers of the three runners give the same results.
Each change to the protocol needs a new case or a new fixture.
