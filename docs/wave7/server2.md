# Wave 7d: server2

- [ADR 0191](../adr/0191-anthropic-extended-thinking.md): the `thinking` option of the
  Anthropic provider (a budget, or adaptive), with the recording `thinking.sse`.
- [ADR 0192](../adr/0192-agent-mcp-node-entry.md): `@foreman-ts/agent-mcp/node` has the stdio
  transport; the main entry loads in a browser; the `node` condition keeps old imports.
- [ADR 0193](../adr/0193-tool-argument-checks-in-every-runtime.md): the tool argument checks in
  the `runTurn` seam of the Node server, and in the Ruby and Python runtimes.
- [ADR 0194](../adr/0194-page-size-source-and-webhook-body.md): the `page[size]` error source,
  the conformance case `list-page-size`, and `session` in the webhook body of Ruby and Python.
- [ADR 0195](../adr/0195-agent-lifetime-per-session.md): one agent for each session in the Node
  server (`perSession`, `close()`), for `AcpAgent` with `keepSession`.
- [ADR 0196](../adr/0196-page-parameters-in-the-node-server.md): `page[size]`, `page[after]`
  and `links.next` in the Node server; `list-page-size` is not pending for Node.
- ADR 0123 and ADR 0131 have an "Amended by" note. The README of `foreman-rails` names the
  `CreateForemanLinks` migration and the list pages.

## For the coordinator

- `packages/server` has the new dev dependency `@foreman-ts/agent-acp` (`workspace:*`), for the
  test with the ACP fixture. `pnpm-lock.yaml` changed by 3 lines.
- `docs-app/tests/guide/agents/mcp.node.mts` says that `@foreman-ts/agent-mcp` loads the stdio
  transport. That is true now only for the Node entry (ADR 0192). The `docs` scope can change
  the comment, and `agents/mcp.md` can name `@foreman-ts/agent-mcp/node`.
- `docs/wave7/node.md` has a note that ADR 0103 replaced `conformanceTurn`.
