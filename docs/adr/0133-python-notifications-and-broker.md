# 0133: Notifications and a broker for more than one process in Python

Status: accepted, 2026-12-04. Wave 7b (polyglot).

## Context

ADR 0053 gave the Python Dovetail server no notifications and one process.

## Decision

- **Notifications.** The Python server has the notifications of the Ruby Dovetail server:
  `notify`, `mark_read`, `archive`, `mark_all_read`, the writes to the own per-user room, and the
  routes `GET /foreman/dovetail/notifications` and `POST /foreman/dovetail/notifications/read-all`.
- **A broker.** A broker sends the room messages to the servers of the other processes, as
  `{ origin, except, message }`. `MemoryBroker` is for tests (two servers on one broker).
  `PostgresBroker(connect)` uses `LISTEN` and `NOTIFY` with a connection factory, so the package
  does not import `psycopg` when it loads. A feed message has no cursor on the wire; each
  process adds it to its own log.

## Consequences

`PostgresBroker` is tested with a fake psycopg 3 connection, not with a real Postgres. A
`NOTIFY` payload must be smaller than 8000 bytes, so a large room message needs another path.
The documents of the doc relay are still in the memory of one process.
