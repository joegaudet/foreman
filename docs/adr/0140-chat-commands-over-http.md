# 0140: The chat commands over HTTP in wave 7

Status: accepted, 2026-12-04. Wave 7b, `ember`. It changes ADR 0033.

## Context

ADR 0101 adds a stop route, multi-agent turns and attachment uploads to the protocol. The
Dovetail connection of `@foreman-ts/ember` (ADR 0033) refused stop, sent only the first agent
of a reply, and sent the URL that the host gave for a file. `ChatCommand` is public, and
`LocalConnection` and `FakeChatConnection` read it.

## Decision

- **Commands.** The new fields `stop.turn`, `message.mode`, `edit.mode` and
  `ChatAttachment.file` are optional. `skill.skills` is required (ADR 0141), so a connection
  that makes skill commands must give it.
- **Stop.** `ChatSession.stopAgents()` names the agent turn that runs: the open turn of the
  holder that is not `pending`, else an open turn of the holder, else the first open agent
  turn. A multi-agent turn makes its turns first, so the last turn is not always the one that
  runs. The connection sends `POST /foreman/turns/{id}/stop` with no body. With no turn, it
  rejects, and the chat shows the message.
- **Multi-agent turns.** A message or an edit for two agents or more is one
  `POST /foreman/turns` with the `agents` relationship in order and `mode`. `authorId` is the
  first agent. With one agent, the request does not change.
- **History operations.** Edit is a new user turn at the parent of the old turn, then the agent
  turn. Regenerate is a new agent turn at the parent of the old one. Both make a branch. The
  branch navigator stays a client view of the tree (ADR 0031).
- **Uploads.** The composer keeps the `File` of each attachment. The connection makes an
  `attachment` resource with the `session` relationship, sends the bytes to
  `POST /foreman/attachments/{id}/content` with the media type of the file, and puts the `url`
  of the answer in the `file` part. An attachment with no `file` keeps its own URL.

## Consequences

The offline queue keeps only the text of a message, as before. A file that a user attaches
while offline does not wait in the queue. The guide page `features/chat-and-turns` still says
that these routes do not exist; wave 7c changes it.
