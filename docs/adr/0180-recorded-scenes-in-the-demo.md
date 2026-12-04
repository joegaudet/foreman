# 0180: Recorded scenes in the demo

Status: accepted, 2026-12-04. Wave 7c. It changes the consequences of ADR 0075 and ADR 0143.

## Context

Wave 7c adds multi-agent turns, history operations, gen-UI parts and approvals with a form step
to the demo, on recorded sessions. The demo runs `LocalConnection` of `@foreman-ts/ember`
(ADR 0143). `LocalConnection` cannot show these features:

- `send()` refuses `edit`, `regenerate`, `mode` and `skill`.
- A new message ignores `parent`, `agents` and `mode`. Each turn has the last turn as its
  parent, and one agent answers.
- A message resource keeps only the text parts, so a `ui` part does not get to the thread.
- The approvals are of the kind `approval` only, and the run gets no `form` function (ADR 0158).

`packages/ember` is outside the scope of 7c.

## Decision

- **Scenes.** The demo has a `Scene` menu: `Chat` (the default) and four recorded scenes:
  `Two agents` (a `round-robin` turn of two agents), `History` (regenerate, the branch
  navigator, edit), `Generative UI` (a Joinery `Card` with a `Table`, rendered by Marquetry) and
  `Approvals` (an approval of a tool call, then a form step).
- **The chat scene** keeps ADR 0075: `LocalConnection`, replay by default, and the own-key and
  OpenRouter live modes. The voice button and the source menu show only in this scene.
- **`RecordedConnection`** (`docs-app/app/demo/recorded-connection.ts`) is a `ChatConnection`
  that plays a recorded session. For each command, the recording of the scene gives the
  resources and the session events that the server sent. The connection adds the envelope of
  each event and plays the frames with the pace of the demo. It runs no agent and keeps no
  history. The chat makes the branches from the `parent` of each turn.
- **The recordings** are in `docs-app/app/demo/scenes.ts`, written by hand in the shapes of the
  Node server. Each scene has its own `ChatSession`, made the first time the visitor selects
  the scene.
- **Tests.** `tests/integration/foreman-demo-test.gts` has one test for each scene, with the
  chat harnesses, `DemoHarness` and the `should` matchers.

## Consequences

The recorded scenes show the client side of the features. They do not run an agent. When
`LocalConnection` supports `parent`, `agents`, `mode`, `edit`, `regenerate`, message parts and
form steps, the scenes can run on it with `ReplayProvider` and `ScriptedAgent`. The 7c report
lists these changes for `packages/ember`.
