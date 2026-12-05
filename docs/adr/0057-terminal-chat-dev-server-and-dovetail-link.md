# 0057: The terminal chat, the dev server, and the Dovetail link of the CLI

Status: accepted, 2026-12-04. Milestone M9. Decisions 21 and 22.

## Context

Decision 21 says that `foreman` chats in the terminal on the same protocol and runs a dev
server. The session events go over Dovetail (ADR 0026). The CLI package does not depend on a
Dovetail package or on `ws`, and this wave must not change the lockfile. `ink` and `react` are
root dependencies, but not dependencies of the CLI.

## Decision

- **A small Dovetail link.** `DovetailLink` speaks the Dovetail protocol over the SSE route of
  the server with the injected `fetch`: a GET of `/foreman/dovetail/sse` opens the stream (the
  first event `open` gives the connection id), and a POST to `/foreman/dovetail/sse/<id>` sends
  each client frame, one at a time. It sends `hello` with the token and waits for `welcome`. It
  has `join(room, since?)`, `write(room, op)`, `sendToolResult`, the store feed and the session
  events. Each `foreman-event` goes through `parseEvent` (from the server, then from the
  client for a `tool.result` of another client). It has no offline queue and no reconnect:
  when the stream closes, the link closes. `@dovetail-ts/core` and the SSE transport can
  replace it when the CLI can have them as dependencies.
- **The chat.** `foreman chat` is a plain readline UI, not `ink`. It uses the commands of the
  Ember chat (ADR 0033): a message is a user turn, its `user` message and an agent turn (ADR
  0027). It joins the room of the session before the first turn. It writes each `token.delta`
  after the name of the agent, and waits for the `finish`, `fail` or `cancel` event of the
  turn machine. For each pending `approval` resource in the feed, it shows the prompt and the
  arguments of the tool call, reads `y` or `n`, and sends a PATCH with `approve` or `deny`. `/exit`
  or the end of stdin stops it. `--message` sends one message and stops; a failed turn gives
  the exit code 1. `--session` continues a session. `--agent` takes a name or an id; with no
  `--agent`, the only agent of the registry is the agent.
- **The user.** A user turn needs `authorId` equal to the principal (ADR 0027), and the
  protocol has no route that gives the principal of a token. So `chat` needs `--user` or
  `FOREMAN_USER`.
- **The dev server.** `foreman dev` makes `createForemanServer` with the memory store and one
  token (`--token`, then `FOREMAN_TOKEN`, then `dev`) for the user `--user` (default `dev`),
  and serves it with `listen` of `@foreman-ts/server` (`--port`, default 4000; `--host`). `-f`
  applies a config file at the start, in process. With no turn runner, an echo agent answers
  each agent turn with the text of the last user message, so a person can try the CLI with no
  model and no key. `--module <path>` imports a module whose default export (or the value of
  its function) gives more server options: `agents` (as `loopAgents(...)` with a provider),
  `runTurn`, `tools`, `authorize`, `vault`, `webhooks`, `clientToolTimeoutMs`. The CLI checks
  that each is a function, an object or a number; it cannot check the signature of a function
  of a JavaScript module. The server stops on SIGINT or SIGTERM. The dev server has no
  WebSocket route, because `ws` is not a dependency; clients use SSE.

## Consequences

The terminal chat shows text only: it does not render generative UI parts, forms or choices,
and it has no stop (the protocol has no stop route). A `whoami` route in the protocol can
remove `--user`. A richer UI with `ink` needs `ink` and `react` as dependencies of the CLI.
