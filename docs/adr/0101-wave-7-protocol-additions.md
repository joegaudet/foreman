# 0101: The wave 7 additions to the protocol

Status: accepted, 2026-12-04. Wave 7a.

## Context

Wave 7 adds stop, whoami, uploads, skill toggles for one session, multi-agent turns, new
message parts, totals and times, two error codes and the resume of a tool call after an
approval. Each change must be additive: the servers, the gems and the clients of version 1
must keep working.

## Decision

- **Optional attributes.** `OPTIONAL_ATTRIBUTES` names the new attributes of existing
  resources: `session.skills`, `session.usage`, `session.costUsd`, `turn.startedAt`,
  `turn.endedAt` and `turn.mode`. They are not in the `required` list of the OpenAPI document,
  so a server that does not set them still passes the attribute checks. A later version can
  make them required when all servers set them.
- **Stop.** `POST /foreman/turns/{id}/stop` gives 200 and the turn. The turn goes to
  `cancelled`, each tool call that runs goes to `cancelled`, and the session goes to `idle`.
  A turn that has ended does not change, and the answer is 200.
- **Whoami.** `GET /foreman/whoami` gives `{ "data": { "type": "principal", "id": … } }`.
- **Attachments.** `attachment` is a resource (`name`, `mediaType`, read-only `size`, `url`
  and `createdAt`, relationship `session`). A client makes it with JSON:API, then sends the
  bytes to `POST /foreman/attachments/{id}/content` with the media type of the file.
  `GET /foreman/attachments/{id}/content` gives the bytes. A second upload is 409, and a file
  above the limit of the server is 422.
- **Skill toggles.** `session.skills` is `{ enabled, disabled }`, two lists of skill names.
  A new session has two empty lists.
- **Multi-agent turns.** `POST /foreman/turns` with `author: agent` takes the relationship
  `agents` (the agents, in order) and the attribute `mode`. `authorId` is the first agent. The
  server makes one turn for each agent. Each next turn has the turn before it as `parent`.
- **Message parts.** `tool-result` (`toolCall`, `result`, `error`) and `thinking` (`text`,
  `signature`).
- **Errors.** `session-busy` (409): a new turn while an agent turn runs. `budget-exceeded`
  (429) has `Retry-After` only when the budget has a reset time. A session budget has none.
- **Resume after an approval.** The server sends the session event `tool.resume`
  (`toolCall`, `turn`, `approval`, `approved`, `reason`) after an approval answer. The process
  that runs the turn resumes the tool call. The machines need no new event: `approve` or
  `deny`, then `answerHuman`, already resume the call. The machines now keep their context in
  a snapshot (`static persist`), and `restoreMachine(name, snapshot)` restores a machine after
  a restart.
- **Event times.** Each session event already has `at`. A fixture row checks that an event
  with no `at` is refused.

## Consequences

The registry, the Benchdog adapter and the inspector got the small changes that a new
resource type and a new event type need to compile. The Ruby and Python copies of the schemas
(`data/schemas.json`) must be copied again by the polyglot agent.
