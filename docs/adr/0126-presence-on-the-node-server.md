# 0126: Presence on the Node server

Status: accepted, 2026-12-04. Wave 7b, node.

## Context

The protocol has the server event `presence` (`members`, `holder`), but the Node server did
not send it. Dovetail has no hook for a join or a leave of a room. The Dovetail client sends a
`ping` on each heartbeat (30 s by default).

## Decision

- The bridge puts a watch on the transport of each Dovetail connection (it wraps
  `accept`). The watch reads the frames: the `welcome` gives the user, and the `ack` of a
  `join` puts the user in the room of the session.
- A `leave`, a close of the connection, or no frame for `presenceTimeoutMs` takes the
  connection out of its rooms. After the timeout the server also closes the connection. The
  default timeout is 60000 ms, two heartbeats of the client. The timer uses the Dovetail
  `clock`, so tests use a `FakeClock`.
- The server sends `presence` when the set of users of a room changes. A second connection of
  the same user does not change it. Each member has `kind: 'user'`. `holder` is the holder of
  the session machine.

## Consequences

The members are only users with a connection. Agents are not members; `holder` shows the
agent that has the turn. A change of the holder alone sends no `presence` event: the
`machine` events of the session already carry it.
