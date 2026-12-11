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
  approval of each call and runs it. It checks the arguments of each call against the JSON
  Schema of its tool before the approval (ADR 0110): bad arguments fail the call with a clear
  error for the model.
- `modelHistory` and `storedMessage`: the stored messages of a session with their tool calls
  and results, for the model, and back (ADR 0113).
- `EmbeddingProvider` and `checkEmbeddings`: the optional embeddings API of a provider
  (ADR 0112).
- `decideApproval`: the policy of a tool (`auto`, `ask` or `deny`) with argument rules.
- `Budget`: token, cost, step and time limits for a session or a user. `costOf` gives the
  cost of a request from a `ModelPrice`.
- `MODEL_PRICES` and `priceOf`: the list prices of known models (ADR 0066). See "Cost".
- `TurnTracer` and `GEN_AI`: the tracer seam of the turn runner and the names of the
  OpenTelemetry GenAI attributes (ADR 0065). See "Spans".
- `buildRequest`: the context builder and the prompt cache layout.
- `compactHistory` and `providerSummarizer`: rolling summaries of old turns.
- `trimOutput`, `MemoryOutputStore` and the `fetch_output` tool: trimmed tool output with a
  handle.
- `readSse`, `readNdjson`, `HttpError`: helpers for the provider packages.
- `runAgentTurn` and `AgentTurn`: the turn state of an agent adapter (ADR 0041). See "Agent
  adapters".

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

## Cost

Each `usage` event has the cost of its request in `costUsd`. The `price` of the config gives
the price of the model. Without `price`, the runner uses `priceOf(model)`: the entry of the
model in `MODEL_PRICES`, or of the longest id of the table that is a part of the model id
(`anthropic.claude-opus-5-5`, `claude-sonnet-4-6-20260101`). An unknown model costs 0.
`price: null` turns the cost off.

`MODEL_PRICES` has the list prices of the Anthropic first-party API and of OpenAI in US
dollars for one million tokens, as known on 2026-12-04. `HOSTED_MODEL_PRICES` has one table
for each host of open models (`groq`, `fireworks`): the runner uses the table whose
key is the name of the provider (ADR 0115). Give your own prices with `price`, or with your own
table:

```ts
const prices = { ...MODEL_PRICES, 'gpt-x': { input: 1, output: 4, cacheRead: 0.25 } }
new LoopAgent({ name, provider, model, price: priceOf(model, prices) })
```

## Spans

Give `tracer` (a `TurnTracer`) in the run options, and the runner makes one span for each
request to the model and one span for each tool run:

- `chat <model>`, kind `client`: `gen_ai.operation.name`, `gen_ai.provider.name` (the name of
  the provider), `gen_ai.request.model`, `gen_ai.request.max_tokens`,
  `gen_ai.request.temperature`, `gen_ai.agent.name`, then `gen_ai.usage.input_tokens`,
  `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens`,
  `gen_ai.usage.cache_creation.input_tokens`, `foreman.cost_usd` and
  `gen_ai.response.finish_reasons`. A retry is a new span.
- `execute_tool <tool>`, kind `internal`: `gen_ai.tool.name`, `gen_ai.tool.call.id` and
  `gen_ai.tool.type`.

A failed request or tool marks its span with `fail(message)`. Core has no OpenTelemetry
dependency; `@foreman-ts/server` makes a `TurnTracer` from an OpenTelemetry tracer.

A span can have `run(work)` (ADR 0198): it runs `work` while the span is the active span of the
host. The runner calls the provider, each step of its stream, and each tool through `run`. Thus
the requests that they send are in the context of their span. A span with no `run` works as
before.

## The prompt cache layout

`buildRequest` puts the parts that change least first: the system prompt and the rules, the
tools (in the order of their names), the skill index, the summary, then the history. It puts
a cache breakpoint at the end of the stable prefix, after the summary, and on the last
message. That is three breakpoints at most. The system prompt marks tool results as data,
not instructions.

## Agent adapters

An adapter of a remote agent, an agent SDK or a CLI agent implements `Agent` with
`runAgentTurn`. The body of the adapter reads its source and gives the events that the
methods of `AgentTurn` return. `AgentTurn` drives the turn machine of the caller and one
tool-call machine for each call, keeps the messages with their ids, and adds the usage.
`runAgentTurn` ends the turn: `finish` when the body returns, `fail` when it throws, and
`cancel` at once when the signal aborts.

```ts
import { runAgentTurn } from '@foreman-ts/core'
import type { Agent, RunOptions, TurnInput } from '@foreman-ts/core'

class EchoAgent implements Agent {
  readonly name = 'echo'
  run(input: TurnInput, options: RunOptions = {}) {
    return runAgentTurn(input, options, {}, async function* (turn) {
      yield* turn.text('You said: ')
      yield* turn.toolCall('c1', 'search', { q: 'x' }) // the remote side runs it
      yield* turn.toolResult('c1', { ok: true, value: 'found' })
      yield* turn.usage({ inputTokens: 10, outputTokens: 4 })
    })
  }
}
```

- `toolCall(id, name, args, { local: true })` and `runTools()`: a call of a Foreman tool that
  the adapter runs here, with the approval policy (ADR 0016).
- `toolCall(id, name, args, { defer: true })`, `approveCall(id)` and `startCall(id)`: a remote
  call that waits for a person (an ACP permission request).

## The agent contract suite

`@foreman-ts/core/contract` has the agent contract suite (ADR 0041). Each agent adapter runs
it. It does not depend on a test runner:

```ts
import { agentContract } from '@foreman-ts/core/contract'

for (const c of agentContract({ create: context => makeAgent(context.scenario) })) it(c.name, c.run)
```

`create` gets a scenario (`text`, `history`, `tool`, `error`, `cancel`, and `approval` for an
agent that runs Foreman tools) and gives an agent on a fake remote side that acts as the
scenario says (`CONTRACT` has the values). Each case checks the order of the machine events
against the protocol and the machines, the message ids, the text, the tool calls, the
result, and that the agent drives the turn machine of the caller. `ScriptedAgent` is the
reference agent of the suite, and a fake agent for other tests. `conformanceAgent(name, mode)`
gives the agent of a server under conformance test, for the modes `wait`, `reply` and `ask`
(ADR 0114).
