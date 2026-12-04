# @foreman-ts/core

The agent loop of Foreman (ADR 0004, ADR 0009). No DOM and no Node API: it runs in Node and in
a browser.

- `Provider`: streams the answer of a model to one `ProviderRequest` as `ProviderChunk`s
  (the contract of `@foreman-ts/protocol`). The provider packages implement it.
- `Agent`: runs turns and gives `AgentEvent`s. `LoopAgent` is the built-in agent: a loop over
  a `Provider`.
- `runTurn` and `TurnRunner`: drive the turn machine and one tool-call machine for each call
  (`@foreman-ts/machines`). Each machine event that they send is an `AgentEvent`, so the
  server can send the same event over Dovetail.
- `ToolRouter`: keeps the tools, gives their definitions in a stable order, decides the
  approval of each call and runs it.
- `decideApproval`: the policy of a tool (`auto`, `ask` or `deny`) with argument rules.
- `Budget`: token, cost, step and time limits for a session or a user. `costOf` gives the
  cost of a request from a `ModelPrice`.
- `buildRequest`: the context builder and the prompt cache layout.
- `compactHistory` and `providerSummarizer`: rolling summaries of old turns.
- `trimOutput`, `MemoryOutputStore` and the `fetch_output` tool: trimmed tool output with a
  handle.
- `readSse`, `readNdjson`, `HttpError`: helpers for the provider packages.

## Run a turn

```ts
import { Budget, LoopAgent, MemoryOutputStore } from '@foreman-ts/core'
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'

const agent = new LoopAgent({
  name: 'helper',
  provider: new AnthropicProvider({ apiKey }),
  model: 'claude-sonnet-4-5',
  instructions: 'You help with maps.',
  tools: [
    {
      name: 'search',
      description: 'Finds a place.',
      inputSchema: { type: 'object', properties: { q: { type: 'string' } } },
      approval: 'auto',
      run: async ({ q }) => find(String(q)),
    },
  ],
  trim: { limit: 8000, store: new MemoryOutputStore() },
  budgets: [new Budget({ maxSteps: 20, maxCostUsd: 1, timeoutMs: 120_000 })],
  price: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
})

for await (const event of agent.run(
  { turnId: 't1', history: [{ role: 'user', content: [{ type: 'text', text: 'Find Halifax' }] }] },
  { signal, approve: async request => ({ approved: await askUser(request) }) },
)) {
  if (event.type === 'machine') send(event) // a machine event for Dovetail
  if (event.type === 'text-delta') sendToken(event.message, event.text)
  if (event.type === 'done') save(event.result)
}
```

## The turn

One step is one request to the model. Before each step, the runner checks each budget. The
first token sends `stream`. Each tool call sends `requestTool` on the turn. The approval
policy then sends `run`, `deny` or `requestApproval` on the tool-call machine. An `ask` call
puts the turn in `awaitingHuman` until the `approve` function answers. Approved calls run at
the same time. Each result sends `succeed` or `fail`, then `receiveToolResult`. When the last
call has its result, the turn streams again (an eventless transition) and the next step
starts. A step with no tool call sends `finish`.

The signal sends `cancel` to the turn and to each open tool call. A time limit or an error
sends `fail`. A rate-limit error before the first token waits and tries again.

## The prompt cache layout

`buildRequest` puts the parts that change least first: the system prompt and the rules, the
tools (in the order of their names), the skill index, the summary, then the history. It puts
a cache breakpoint at the end of the stable prefix, after the summary, and on the last
message. That is three breakpoints at most. The system prompt marks tool results as data,
not instructions.
