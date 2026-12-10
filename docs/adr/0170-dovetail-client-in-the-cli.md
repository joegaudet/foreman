# 0170: The Dovetail client in the CLI

Status: accepted, 2026-12-04. Wave 7b, cli. Changes ADR 0057.

## Context

ADR 0057 gave the CLI a small Dovetail link of its own, with no reconnect, because the CLI
could not depend on a Dovetail package. Wave 7 adds `@dovetail-ts/core` and
`@dovetail-ts/transport-sse` as dependencies of the CLI. The Node server now closes a Dovetail
connection that sends no frame for 60 s (ADR 0126), and sends `presence` when a user joins a
room.

## Decision

- `DovetailLink` keeps its API (`connect`, `join`, `write`, `sendToolResult`, `onFeed`,
  `onEvent`, `onClose`, `close`). It now wraps the `Connection` of `@dovetail-ts/core` on the
  `SseTransport`, with the injected `fetch`.
- The connection connects again after a drop with a backoff, and joins each room again from
  its last feed cursor. So the events that the server sent while the link was down come after
  the reconnect.
- `connect` fails when the first attempt does not open: reconnect is only for a link that
  opened one time.
- The link sends a ping each 30 s (`HEARTBEAT_MS`), half of the timeout of the server.
- `network` is `ALWAYS_ONLINE`: Node has no `online` event.
- `onClose` runs only when the link stops for good: a call to `close()`, a fatal error, or a
  token that the server refuses (`unauthorized` does not change on a retry). `isOpen` is true
  when the link can send now; `isClosed` is true after it stops for good.
- A refused join gives `DovetailError` with the code (`forbidden: ...`). A refused write gives
  `DovetailError` with the status (`409 ...`).
- `parseSseText` is removed: the SSE transport parses the stream.
- The link gives each session event to `onEvent` after `parseEvent`, `presence` too.

## Consequences

The chat and the bridge continue after a short network drop. `FeedOp` is now the `StoreOp` of
the Dovetail protocol (`Parameters<Connection['write']>[2]`), so the CLI does not depend on
`@dovetail-ts/protocol` directly.
