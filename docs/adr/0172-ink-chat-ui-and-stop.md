# 0172: The Ink chat UI, stop, and multi-agent turns in the chat

Status: accepted, 2026-12-04. Wave 7b, cli. Changes ADR 0057.

## Context

ADR 0057 made `foreman chat` a plain readline UI with text only and no stop. Wave 7 adds `ink`
and `react` as dependencies of the CLI, the stop route (ADR 0101), multi-agent turns (ADR
0122), and `thinking` message parts.

## Decision

- **The view model.** `chat-view.ts` is a plain reducer (`chatReducer`) with a small store
  (`ChatStore`). Its inputs are the session events (`token.delta`, the `turn` machine events,
  `presence`, `error`) and the resources of the store feed (`turn`, `tool-call`, `approval`,
  `message`). Its state has the lines (user, agent, thinking, tool call, notice), the current
  turn, the pending approval and the members.
- **Thinking text.** The server puts the `thinking` parts in the assistant message when the
  turn ends. The view model shows them before the text of the turn.
- **The Ink UI.** `chat-ui.ts` renders the view model with `createElement` (no JSX, so the
  package needs no JSX config). Enter sends, Esc stops the current turn, `y` or `n` answers the
  approval, and `/exit` or Ctrl+C ends the chat. The CLI loads Ink and React with `import()`
  only for this UI.
- **When.** The chat uses Ink when stdin is a terminal and there is no `--message`. In all
  other cases it uses the plain lines of ADR 0057, so scripts and pipes see the same output.
- **Stop.** A stop sends `POST /foreman/turns/{id}/stop` for the current turn: the turn of the
  last `stream` or `token.delta` event, else the last agent turn that the chat made. In a
  multi-agent turn that is the turn of the agent that runs now, and the stop ends the queue
  (ADR 0122). In the plain mode, Ctrl+C during a turn stops it (`CliIo.interrupt`, default
  SIGINT).
- **Multi-agent turns.** `--agent a,b` sends one agent turn with the relationship `agents`.
  The chat waits for the end of a turn of each agent, or for the first `cancel`.

## Consequences

The tests check the reducer with plain `expect`, `ChatView` with `renderToString` of Ink, and
the keys of `ChatApp` on a fake terminal. `ink-testing-library` is not installed and is not
necessary. The chat does not render generative UI parts, forms or choices yet.
