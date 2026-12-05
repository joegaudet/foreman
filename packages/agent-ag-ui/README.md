# @foreman-ts/agent-ag-ui

Remote agents over AG-UI for Foreman (ADR 0004, ADR 0042). `AgUiAgent` is a Foreman `Agent` on
an AG-UI agent. By default it uses the `HttpAgent` of `@ag-ui/client`: it posts the run input
and reads the SSE events.

```ts
import { AgUiAgent } from '@foreman-ts/agent-ag-ui'

const agent = new AgUiAgent({
  name: 'research',
  url: 'https://agents.example.com/research',
  headers: { authorization: `Bearer ${token}` },
  threadId: sessionId,
  tools: [weatherTool], // Foreman tools: AG-UI frontend tools
})
```

- **Input.** Each run sends the history as AG-UI messages, the definitions of the Foreman
  tools, the thread id and a run id (`<turn>-r<n>`). Image parts are not sent.
- **Events.** `TEXT_MESSAGE_CONTENT` and `TEXT_MESSAGE_CHUNK` give text. `TOOL_CALL_START`,
  `TOOL_CALL_ARGS`, `TOOL_CALL_END` and `TOOL_CALL_CHUNK` give a tool call. `TOOL_CALL_RESULT`
  gives the result of a call that the remote agent ran. `RUN_FINISHED` gives the usage, and
  `RUN_ERROR` fails the turn.
- **Foreman tools.** When the remote agent calls a Foreman tool, the adapter runs it here with
  the approval policy, then starts a new run with the tool results (`maxRuns`, default 8).
- **Interrupts.** A `RUN_FINISHED` with an `interrupt` outcome pauses the run (ADR 0156). An
  interrupt with the `toolCallId` of a call of the run goes to the `approve` function of the
  run, as the approval of that call. Each other interrupt is a form step of the turn (the `form`
  function of the run, ADR 0158), or goes to the `interrupt` function of the config when it is
  given. Then a new run sends the answers in `resume` (`{ approved, reason }` for an
  approval). With neither function, another interrupt ends the turn.
- **Stop.** The signal calls `abortRun()` of the AG-UI agent; an `HttpAgent` then aborts its
  request. A stop while an interrupt waits cancels the turn at once.
- `agent` takes another AG-UI agent object (any `AbstractAgent`).

The tests run the agent contract suite on `HttpAgent` with `RecordedFetch`. The recordings in
`recordings/` follow the documented AG-UI event format. They do not come from a live AG-UI
server.
