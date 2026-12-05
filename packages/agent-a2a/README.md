# @foreman-ts/agent-a2a

Remote agents over A2A for Foreman (ADR 0004, ADR 0043). `A2AAgent` is a Foreman `Agent` on an
A2A agent, with the client of `@a2a-js/sdk` (A2A protocol 1.0).

```ts
import { A2AAgent } from '@foreman-ts/agent-a2a'

const agent = new A2AAgent({
  name: 'travel',
  url: 'https://agents.example.com', // the card is at /.well-known/agent-card.json
  contextId: input => sessionId,
})
```

- **Card.** The first turn reads the agent card and makes a client with the JSON-RPC or the
  HTTP+JSON transport. `client` takes a client that you made.
- **Input.** Each turn sends the last user message with `SendStreamingMessage`. A2A keeps the
  conversation of a context id on the remote side, so give the session id as `contextId`.
- **Answer.** Artifact updates and direct messages give the text. Status messages of a working
  task are progress, not the answer. The message of an `input-required` or a `completed`
  status is the answer when no artifact gave text.
- **Input required.** When a task ends a turn in `input-required` or `auth-required`, the
  next turn of the same context sends its message with the `taskId` of that task, so the
  remote agent continues the task (ADR 0152).
- **Errors.** A `failed` or `rejected` task and a JSON-RPC error fail the turn.
- **Stop.** The signal aborts the stream and sends `CancelTask` for the task.
- A2A has no tool calls in its protocol, so the turn has no tool-call events. The contract
  suite runs the `text`, `history`, `error` and `cancel` scenarios.

The tests use the real client of the SDK with `RecordedFetch`. The recordings in `recordings/`
follow the documented JSON-RPC format of A2A 1.0. They do not come from a live A2A agent.
