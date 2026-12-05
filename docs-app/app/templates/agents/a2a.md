# A2A

`A2AAgent` of `@foreman-ts/agent-a2a` runs a remote A2A agent as a Foreman `Agent`, with the
client of `@a2a-js/sdk` (A2A 1.0). It passes the agent contract suite.

```ts
import { A2AAgent } from '@foreman-ts/agent-a2a'

const agent = new A2AAgent({
  name: 'travel',
  url: 'https://agents.example.com',
  contextId: sessionId,
})
```

| Option      | Default            | What it does                                                                       |
| ----------- | ------------------ | ---------------------------------------------------------------------------------- |
| `url`       | None               | The base URL of the agent. Give `url` or `client`.                                 |
| `cardPath`  | The A2A default    | The path of the agent card. The default card is at `/.well-known/agent-card.json`. |
| `client`    | Made from the card | An A2A client (`sendMessageStream` and `cancelTask`).                              |
| `fetch`     | The global `fetch` | The `fetch` of the card and the transports.                                        |
| `contextId` | The turn id        | A string, or a function of the turn input.                                         |

- The first turn reads the agent card and makes a client with the JSON-RPC or the HTTP+JSON
  transport.
- A2A keeps the conversation of a context id on the remote side. So each turn sends only the
  last user message. Give the session id as `contextId`.
- Artifact updates and direct messages give the text. The message of an `input-required` or a
  `completed` status is the answer when no artifact gave text.
- A `failed` or `rejected` task and a JSON-RPC error fail the turn.
- The signal aborts the stream and sends `CancelTask` for the task.
- A2A has no tool calls in its protocol, so the turn has no tool calls.

## Input required

When a task ends a turn in `input-required` or `auth-required`, the agent keeps its task id for
the context. The next turn of that context sends its message with that `taskId`, and the
remote agent continues the task. Each other status of the task removes it. The agent keeps
these ids in memory, so a restart of the process starts new tasks.
