# 0059: The tool bridge on a developer machine

Status: accepted, 2026-12-04. Milestone M9. Decision 19.

## Context

Decision 19 says that a tool can run on a developer machine through the CLI bridge. ADR 0026
says that the `bridge` execution uses the same path as `client`: the server sends a `tool.call`
event to the room of the session (`session:<id>`) and waits for the first `tool.result` write.
The server does not send a call to a room of the bridge, so the bridge must be in the room of
each session where a call can come.

## Decision

- **The module.** `foreman bridge --module <path>` imports a module. Its default export (or
  the value of its function) is `{ tools: { <name>: handler } }`. A handler is a function
  `(args, { session, turn, toolCall, signal })` that gives a JSON value or throws, or an object
  with `run` and the optional `description`, `inputSchema` and `approval`.
- **Register.** `--register` applies the tools of the module (ADR 0056) as tools with
  `execution: 'bridge'`. Without it, the bridge writes a warning for each tool that the
  registry does not have, or that has another execution.
- **The rooms.** The bridge connects out to the server with the Dovetail link of ADR 0057 and
  the token of the CLI. It joins the room of each session of `GET /foreman/sessions`, then
  looks for new sessions each `--poll` milliseconds (default 2000). `--session <id>` joins only
  the sessions that it names, with no poll. Each join uses `since: c0`, so the room sends its
  feed again, and a call that came before the join is not lost.
- **Which calls run.** The bridge runs a `tool.call` only when its module has the tool, the
  registry tool has `execution: 'bridge'`, the bridge did not see a `tool.result` for the call,
  and the tool-call resource is still `running`. So a replay does not run a call again, and the
  bridge does not take the calls of a `client` tool from a browser. Each call runs once in one
  bridge.
- **The result.** The bridge sends `{ ok: true, result }` or `{ ok: false, error: { message } }`
  as a `tool.result` write. The server keeps the first result (ADR 0026). The bridge writes
  one line for each call. On SIGINT or SIGTERM, the bridge aborts the signal of the handlers
  that run, waits for them, and closes. When the connection closes, the bridge stops with the
  exit code 1.

## Consequences

Each bridge of a user is in the rooms of all the sessions that the token can list; a server
with many sessions sends a lot of feed to the bridge. A room of the bridge (for example
`bridge:<user>`) in the protocol can replace the join of each session. Two bridges with the
same tool both run a call; the server keeps the first result. The bridge does not reconnect.
