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

Each relationship of a resource in an answer has `links.related`:
`/foreman/<plural>/{id}/<relationship>`. A GET of that path gives the related resource (or
null) for a to-one relationship, and a list for a to-many relationship. The server asks the
`authorize` hook to read the resource and each related resource. WarpDrive in links mode needs
these links (ADR 0106).

| Type         | Plural        | Attributes                                                                                                                   | Relationships                                              |
| ------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `session`    | `sessions`    | `title`, `mode`, `state`\*, `createdAt`\*, `updatedAt`\*, `skills`†, `usage`\*†, `costUsd`\*†                                | `agents`, `turns`\*, `livery`, `budget`                    |
| `turn`       | `turns`       | `state`\*, `author`, `authorId`, `humanKind`\*, `usage`\*, `costUsd`\*, `createdAt`\*, `startedAt`\*†, `endedAt`\*†, `mode`† | `session`, `parent`, `messages`\*, `toolCalls`\*, `agents` |
| `message`    | `messages`    | `role`, `parts`, `createdAt`\*                                                                                               | `turn`                                                     |
| `tool-call`  | `tool-calls`  | `name`, `arguments`, `state`\*, `result`\*, `error`\*, `trimmed`\*, `outputHandle`\*                                         | `turn`, `tool`                                             |
| `tool`       | `tools`       | `name`, `description`, `inputSchema`, `execution`, `approval`, `webhookUrl`                                                  |                                                            |
| `rule`       | `rules`       | `name`, `body`, `triggers`                                                                                                   |                                                            |
| `skill`      | `skills`      | `name`, `description`, `body`, `version`\*, `tools`, `triggers`, `pinned`, `enabled`                                         | `livery`                                                   |
| `agent`      | `agents`      | `name`, `kind`, `model`, `instructions`, `config`                                                                            | `provider`, `skills`, `tools`                              |
| `provider`   | `providers`   | `name`, `kind`, `baseUrl`, `credentialRef`                                                                                   |                                                            |
| `mcp-server` | `mcp-servers` | `name`, `transport`, `url`, `command`, `args`                                                                                |                                                            |
| `hook`       | `hooks`       | `name`, `event`, `url`, `enabled`                                                                                            |                                                            |
| `livery`     | `liveries`    | `name`, `document`                                                                                                           |                                                            |
| `approval`   | `approvals`   | `kind`\*, `state`\*, `prompt`\*, `options`\*, `answer`                                                                       | `turn`\*, `toolCall`\*                                     |
| `budget`     | `budgets`     | `scope`, `maxInputTokens`, `maxOutputTokens`, `maxCostUsd`, `maxSteps`, `timeoutMs`, `used`\*                                |                                                            |
| `attachment` | `attachments` | `name`, `mediaType`, `size`\*, `url`\*, `createdAt`\*                                                                        | `session`                                                  |

\* Read-only: only the server sets it. A create or an update that sets it gets 422.

† Optional: a server can leave it out (`OPTIONAL_ATTRIBUTES`, ADR 0101). The OpenAPI document
does not require it.

- A `provider` holds `credentialRef`, the name of the secret in the vault. The API never
  sends or accepts the secret itself (ADR 0009).
- History operations (edit, regenerate, branch) make a new `turn` with a `parent` (ADR 0003).
- The `document` of a `livery` follows the livery JSON Schema. The skill JSON Schema checks the
  frontmatter of a `SKILL.md` file. Both are in `packages/protocol/json/`.
- `session.skills` is `{ "enabled": [...], "disabled": [...] }`: the skill names that the
  session turns on or off for itself. A new session has two empty lists.
- `session.usage` and `session.costUsd` are the sums of the turns of the session.
- `turn.startedAt` is the time that the turn left `pending`. `turn.endedAt` is the time that
  it got to a final state. Each one is null until then.
- A multi-agent turn: `POST /foreman/turns` with `author: agent`, the relationship `agents`
  (the agents, in order) and `mode`. `authorId` is the first agent. The server makes one turn
  for each agent, and each next turn has the turn before it as `parent`.
- The message parts are `text`, `ui`, `tool-call`, `file`, `tool-result` (`toolCall`,
  `result`, `error`) and `thinking` (`text`, `signature`).
- `RESOURCES` in `@foreman-ts/protocol` has the JSON Schema of each attribute. The TypeScript
  types (`SessionResource` and the others) come from the same definitions.

### Routes that are not resources

| Method | Path                                | Answer                                                             |
| ------ | ----------------------------------- | ------------------------------------------------------------------ |
| POST   | `/foreman/turns/{id}/stop`          | 200, the turn. It goes to `cancelled`; its running tool calls too. |
| GET    | `/foreman/whoami`                   | 200, `{ "data": { "type": "principal", "id": "…" } }`              |
| POST   | `/foreman/attachments/{id}/content` | 200, the attachment with `size` and `url`. The body is the file.   |
| GET    | `/foreman/attachments/{id}/content` | 200, the bytes of the file, with its media type.                   |

A stop of a turn that has ended does not change the turn, and the answer is 200. After a stop,
the session goes to `idle`. A second upload of an attachment gets 409. A file that is larger
than the limit of the server gets 422.

## 2. The session events over Dovetail

Each event has the fields `v` (1), `session` (the session id), `seq` (the order of the event,
from 0) and `at` (an ISO 8601 time), and a `type`:

| Type           | Sender | Fields                                                                                      |
| -------------- | ------ | ------------------------------------------------------------------------------------------- |
| `token.delta`  | server | `turn`, `message`, `text`: text that the model streams into a message.                      |
| `machine`      | server | `machine` (`session`, `turn`, `tool-call`), `id`, `event`, `args`: a machine event.         |
| `tool.call`    | server | `toolCall`, `turn`, `name`, `arguments`: the server asks a client to run a tool.            |
| `tool.result`  | client | `toolCall`, `ok`, then `result` or `error` (`message`, `code`): the result of the tool.     |
| `presence`     | server | `members` (`id`, `kind`: `user` or `agent`, `name`), `holder`: who holds the turn.          |
| `notification` | server | `kind` (`run-done`, `approval-needed`, `error`), `title`, `turn`, `toolCall`.               |
| `error`        | server | `code`, `message`: an error of the stream.                                                  |
| `tool.resume`  | server | `toolCall`, `turn`, `approval`, `approved`, `reason`?: an approval answer resumes the call. |

After an approval answer, the server sends `tool.resume`. The process that runs the turn (this
one, another one, or a new one after a restart) runs the call when `approved` is true, and
denies it when it is false. `restoreMachine(name, snapshot)` in `@foreman-ts/machines` makes a
machine again from its snapshot after a restart (ADR 0101).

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
| `session-busy`           | 409    | A new turn starts while an agent turn of the session runs. |
| `unsupported-media-type` | 415    | The body is not `application/vnd.api+json`.                |
| `invalid`                | 422    | An attribute is not valid, or is read-only.                |
| `rate-limited`           | 429    | The token bucket of the user or of the API key is empty.   |
| `budget-exceeded`        | 429    | The budget of the session or of the user is spent.         |

A `rate-limited` answer has a `Retry-After` header with the number of seconds to wait
(ADR 0009). A `budget-exceeded` answer has `Retry-After` only when the budget has a reset time.
A session budget has no reset time.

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

| Part                  | Cases                                                                                                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Resources          | `session-create`, `session-delete`, `session-invalid`, `session-not-found`, `session-read-only`, `provider-no-secret`, `tool-update`, `relationship-links`                                                                               |
| 2. Session events     | `fixtures/events.json`: the valid and invalid events that `parseEvent` of each language must accept or refuse.                                                                                                                           |
| 3. Version and errors | `version`, `version-unsupported`, `media-type`, `rate-limited`, and the error bodies of the other cases.                                                                                                                                 |
| 4. Auth               | `auth-missing`, `auth-invalid`, `whoami`                                                                                                                                                                                                 |
| Wave 7                | `turn-stop`, `attachment-upload`, `session-skills`, `turn-multi-agent`, `message-tool-result`, `message-thinking`, `session-totals`, `turn-times`, `session-busy`, `budget-exceeded`, `approval-resume`, and `fixtures/events-next.json` |

`fixtures/matcher.json` checks that the matchers of the three runners give the same results.
Each change to the protocol needs a new case or a new fixture. `pending.json` lists the cases
that each server does not pass yet (ADR 0100). A server agent removes an id when its server
passes the case.
