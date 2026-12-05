# 0026: The session events over Dovetail

Status: accepted, 2026-12-04. Milestone M3.

## Context

ADR 0010 says that the session events go over Dovetail in the room of the session. The
Dovetail protocol has no message for an application event. It has a store feed of JSON:API
documents, writes with an ack or a reject, CRDT documents and awareness.

## Decision

- **The room.** The room of a session is `session:<id>`. A client joins it with the same
  token as on HTTP. The server allows the join only for a session that exists, and when
  `authorize(principal, 'join', { type: 'session', id })` allows it. A write needs `send`.
- **Server events.** Each server event is a resource of the type `foreman-event` in the
  store feed of the room. Its id is `<session>:<seq>`. Its attribute `event` is the session
  event. The server checks each event with `parseEvent` before it sends it.
- **Resources.** The changed sessions, turns, messages, tool calls and approvals go in the
  same feed, so WarpDrive gets them (ADR 0010, decision 23).
- **Client events.** A client sends a `tool.result` as a Dovetail write: an upsert of one
  `foreman-event` resource. The server checks it with `parseEvent` (from the client). It
  refuses (422) an event that is not a `tool.result` of the session of the room, and refuses
  (409) a result that no tool call waits for. The first result wins.
- **The routes.** The Dovetail routes are under `/foreman/dovetail` in the same Hono app. The
  WebSocket route needs a `ws` server from the host, because `ws` is not a dependency of
  Foreman. Without it, clients use SSE.
- **Tools on a developer machine.** The `bridge` execution uses the same path as `client`:
  the CLI bridge (M9) joins the room as a Dovetail client.

## Consequences

The client side (wave 3) reads the `foreman-event` resources of the feed and gives each event
to `parseEvent`. The Rails and FastAPI servers (M8) use the same room names and resource type.
