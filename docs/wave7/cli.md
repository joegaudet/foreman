# Wave 7b: cli

- [ADR 0170](../adr/0170-dovetail-client-in-the-cli.md): `DovetailLink` wraps the `Connection`
  of `@dovetail-ts/core` on the SSE transport: reconnect, rejoin from the cursor, a ping each
  30 s; `onClose` only when the link stops for good.
- [ADR 0171](../adr/0171-whoami-as-the-chat-user.md): `foreman whoami`; the chat user is
  `--user`, then `FOREMAN_USER`, then whoami.
- [ADR 0172](../adr/0172-ink-chat-ui-and-stop.md): the chat view model reducer, the Ink UI on a
  terminal, stop of the current turn, thinking text, tool calls, and `--agent a,b`.
- [ADR 0173](../adr/0173-foreman-eval.md): `foreman eval <module>` on `runEval`; new dependency
  `@foreman-ts/evals` (workspace).
- [ADR 0174](../adr/0174-workbench-plugin-version.md): the version comes from `package.json`;
  the plugin lists `eval` and `whoami`.
