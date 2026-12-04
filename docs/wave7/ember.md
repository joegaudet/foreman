# Wave 7b: ember

- ADR 0140: the chat commands over HTTP (stop of the running turn, multi-agent turns, edit and
  regenerate with the mode, attachment uploads); the new `ChatCommand` fields are optional.
- ADR 0141: skill toggles for one session (`session.skills` by name), and the session cost in
  `<TurnBar>`.
- ADR 0142: the render test with a real WarpDrive store, and the WarpDrive build config of
  `test-app`; links mode needs `links.related` from the servers.
- ADR 0143: `LocalConnection` is in `@foreman-ts/ember`, which depends on `@foreman-ts/core`.
- ADR 0144: the turn and tool-call times in `ChatSession`, the latency with no trace, and the
  history as the prompt in the inspector.
- ADR 0145: YAML liveries; no Ajv in the browser, Ajv only in a unit test.
- ADR 0146: `@nonce` on `<Livery>` and `<Launcher>`, and a CSSOM accent in `<Turn>`.
- ADR 0147: form steps are Formwright forms through Marquetry.
