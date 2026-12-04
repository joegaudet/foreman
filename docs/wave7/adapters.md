# Wave 7: adapters

- [ADR 0150](../adr/0150-webllm-tool-call-repair.md): tool-call repair in the WebLLM provider,
  with the repair code of `provider-openai`.
- [ADR 0151](../adr/0151-mcp-agent-and-elicitation.md): `McpAgent`, and MCP elicitation for the
  approvals of a served agent.
- [ADR 0152](../adr/0152-a2a-input-required-in-the-next-turn.md): an A2A task that waits for
  input continues in the next turn of its context.
- [ADR 0153](../adr/0153-acp-sessions-kept-open.md): an ACP session stays open between
  turns; stop, an error and `close()` end it.
- [ADR 0154](../adr/0154-foreman-tools-in-the-agent-sdks.md): Foreman tools in the Claude Agent
  SDK, the AI SDK and the OpenAI Agents SDK, through a tool bridge.
- [ADR 0155](../adr/0155-langgraph-foreman-tools.md): Foreman tools in a LangGraph graph, as
  tools that the graph gives back; `onDisconnect: 'cancel'`.
- [ADR 0156](../adr/0156-ag-ui-interrupts.md): AG-UI interrupts become approvals or go to the
  `interrupt` function, and a new run resumes them; stop calls `abortRun()`.
- [ADR 0157](../adr/0157-acp-keep-session-is-opt-in.md): the open ACP session is opt-in
  (`keepSession`).

## Opt-in live tests

Each script runs `tests/live/*.live.ts` of its package with `vitest.config.ts` of the package.
The coordinator adds the root scripts:

| Root script           | Command                                                   | Environment                                |
| --------------------- | --------------------------------------------------------- | ------------------------------------------ |
| `test:live:ag-ui`     | `pnpm --filter @foreman-ts/agent-ag-ui test:live:ag-ui`   | `AG_UI_URL`                                |
| `test:live:a2a`       | `pnpm --filter @foreman-ts/agent-a2a test:live:a2a`       | `A2A_URL`                                  |
| `test:live:agent-sdk` | `pnpm --filter @foreman-ts/agent-sdk test:live:agent-sdk` | `FOREMAN_LIVE_CLAUDE=1` and a Claude login |
| `test:live:acp`       | `pnpm --filter @foreman-ts/agent-acp test:live:acp`       | `ACP_COMMAND`                              |

`test:live:webllm` is not added: WebLLM needs a browser with WebGPU, and the repo has no
browser test runner for a package.

## Not done

- **Form steps.** Core has no form step for adapters: `RunOptions` has only `approve`, and
  `AgentTurn` has only `approveCall`. A form interrupt of AG-UI goes to the `interrupt` function
  of `AgUiAgent`, and a form elicitation of MCP goes to the `elicit` function of `McpAgent`.
  Core needs a `form` function in `RunOptions` and an `AgentTurn` method that sends
  `requestHuman('form')` and `answerHuman`.
- **WebLLM live test.** See above.

## Wiring for the Node server

- An `AcpAgent` with `keepSession: true` serves one Foreman session: make one for each
  session, and call `close()` when the session ends (ADR 0157). The default starts a process
  for each turn.
- Give the registry tools to the SDK adapters with `tools` (ADR 0154, ADR 0155).
