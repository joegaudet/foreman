# 0053: A small Dovetail server in Python

Status: accepted, 2026-12-04. Milestone M8.

## Context

The FastAPI package must send the session events over SSE and WebSocket through Dovetail
(ADR 0026). Dovetail has a TypeScript server and a Ruby server, but no Python package.

## Decision

- **A port of the Ruby server.** `foreman_fastapi.dovetail` has `parse_message` (the trust
  boundary for client frames, with the limits of the Dovetail protocol) and `DovetailServer`
  with the server rules of the Dovetail protocol, version 1: `hello` and `welcome` with the
  `authenticate` hook, `ping`, `join` with `since`, `leave`, the store feed with `c<n>`
  cursors, `write` with `handle_write`, `ack` and `reject`, the doc relay with `doc-sync`, and
  awareness. A relay does not go back to its sender.
- **No notifications.** The server keeps no notifications. A user can join only the own
  per-user room, and a write to a per-user room gets a 422 reject.
- **The routes.** `GET /foreman/dovetail/ws` (WebSocket), and `GET /foreman/dovetail/sse` with
  `POST /foreman/dovetail/sse/{connection}`, as in `@dovetail-ts/server`. The SSE stream starts
  with an `open` event that has the id of the connection, and sends a comment line each 15
  seconds.
- **One process.** The rooms, the feed log and the documents are in memory.

## Consequences

Remove the module when Dovetail has a Python package. The conformance suite of Dovetail does
not run against this server. Clients in more than one process need a shared fan-out, which
is not done.
