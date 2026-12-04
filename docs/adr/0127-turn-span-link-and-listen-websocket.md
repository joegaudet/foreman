# 0127: The link of the turn span, and the WebSocket server of listen

Status: accepted, 2026-12-04. Wave 7b, node. It adds to ADR 0065 and ADR 0027.

## Context

The run of an agent turn goes on after the answer to `POST /foreman/turns`, so the
`invoke_agent` span was the root of its own trace, with no tie to the request. `listen()`
served the Dovetail WebSocket route only when the host gave a `ws` server.

## Decision

- The HTTP span of each request is in the Hono context. The turn create gives its span
  context to `startAgentTurn`. The `invoke_agent` span has a **link** to it, not a parent:
  the run can end long after the request span. The next turns of a multi-agent turn have the
  same link.
- `listen()` makes `new WebSocketServer({ noServer: true })` of `ws` when the host gives none,
  and closes it at `close()`. `ws` is a dependency of the server.

## Consequences

A trace viewer shows the request and the run as two traces with a link. A client can use the
WebSocket route of `listen()` with no setup.
