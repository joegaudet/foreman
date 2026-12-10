# 0185: Thinking and tool-result parts in a turn

Status: accepted, 2026-12-04. Wave 7d, `ember2`.

## Decision

- `<Turn>` shows a `thinking` part in a `<details>` element: collapsed by default, with the
  `Thinking` summary as the toggle. The element keeps the open state, so there is no flag and
  no machine.
- `<Turn>` shows a `tool-result` part (the result as JSON, or the error) only when the turn has
  no tool call with that id. `<ToolCall>` already shows the result of a call of the turn. The
  Node server and `LocalConnection` send both, so the result would show twice.
- `TurnHarness` reads them: `thinking()`, `thinkingOpen()`, `toggleThinking()` and
  `toolResults()`.
