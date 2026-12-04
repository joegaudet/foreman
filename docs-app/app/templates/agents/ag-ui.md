# AG-UI

`AgUiAgent` of `@foreman-ts/agent-ag-ui` runs a remote AG-UI agent as a Foreman `Agent`. It
posts the run input and reads the SSE events with the `HttpAgent` of `@ag-ui/client`. It passes
the agent contract suite.

```ts
import { AgUiAgent } from '@foreman-ts/agent-ag-ui'

const agent = new AgUiAgent({
  name: 'research',
  url: 'https://agents.example.com/research',
  headers: { authorization: `Bearer ${token}` },
  threadId: sessionId,
  tools: [weatherTool],
})
```

| Option           | Default            | What it does                                                          |
| ---------------- | ------------------ | --------------------------------------------------------------------- |
| `url`, `headers` | None               | The AG-UI endpoint. Give `url` or `agent`.                            |
| `agent`          | An `HttpAgent`     | Another AG-UI agent object (any `AbstractAgent`).                     |
| `fetch`          | The global `fetch` | The `fetch` of the `HttpAgent`.                                       |
| `threadId`       | The turn id        | The AG-UI thread id.                                                  |
| `tools`          | `[]`               | Foreman tools. The remote agent gets them as AG-UI frontend tools.    |
| `maxRuns`        | 8                  | The most runs in one turn.                                            |
| `interrupt`      | None               | Answers each interrupt that is not an approval (see below).           |
| `price`          | None               | The price of the model, for the cost of the usage that the run gives. |
| `forwardedProps` | `{}`               | The `forwardedProps` of each run.                                     |

Each run sends the history as AG-UI messages. Image parts are not sent. The text events give
the text, and the tool-call events give each call. `TOOL_CALL_RESULT` gives the result of a
call that the remote agent ran. `RUN_ERROR` fails the turn.

## Foreman tools

The remote agent can call a tool of `tools`. The call runs here, with the approval policy and
the `approve` function of the run. Then a new run sends the results.

## Interrupts

A `RUN_FINISHED` with an `interrupt` outcome pauses the run. Give `approve` and `form` to the
turn:

```ts
const turn = agent.run(input, {
  approve: async request => ask(`Run ${request.name}?`),
  form: async request => showForm(request.prompt, request.fields),
})
```

| Interrupt                                         | Answer                                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| It has the `toolCallId` of a call of the run      | The approval of that call: `approve`. The resume payload is `{ approved, reason }`.                                                        |
| Another interrupt, with `interrupt` in the config | `interrupt(interrupt, signal)` gives the status and the payload.                                                                           |
| Another interrupt, with `form` in the run         | A form step of the turn. The fields come from `responseSchema`. A submitted form resumes with its values, else with `status: 'cancelled'`. |
| Another interrupt, with neither function          | The turn ends.                                                                                                                             |

A new run sends the answers in `resume`, in the same turn.

## Stop

The signal of the turn calls `abortRun()` of the AG-UI agent. A stop while an interrupt waits
cancels the turn at once.
