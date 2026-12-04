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
