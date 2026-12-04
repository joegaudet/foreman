# Observability

Foreman has four tools to see what an agent does: the inspector panel, OpenTelemetry spans,
session record and replay with an eval runner, and cost tracking.

## The inspector

`<Inspector>` of `@foreman-ts/inspector` shows the turns of a session, the prompt of each turn,
the cache hits, the tool calls, the tokens, the cost, the latency and the state of each
machine. Put an `InspectorTrace` between the connection and the session for the times:

```gts
import { Chat, ChatSession } from '@foreman-ts/ember'
import { Inspector, InspectorTrace } from '@foreman-ts/inspector'

// in the constructor of the component:
this.trace = new InspectorTrace({ limit: 200 })
this.session = ChatSession.for(this, { id, user, connection: this.trace.wrap(connection) })

<template>
  <Chat @session={{this.session}} />
  <Inspector @session={{this.session}} @trace={{this.trace}} />
</template>
```

The client does not get the full prompt, so the inspector shows the last user message as the
prompt.

## OpenTelemetry

The turn runner makes a `chat <model>` span for each model request and an `execute_tool
<tool>` span for each tool run, through the `TurnTracer` seam of core. The Node server makes
the HTTP spans and an `invoke_agent <agent>` span for each agent turn with
`@opentelemetry/api`. Give `tracer`, or register an OpenTelemetry SDK.

The spans use the GenAI attribute names: `gen_ai.operation.name`, `gen_ai.request.model`,
`gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, the cache tokens, and
`foreman.cost_usd`. The Rails engine and the FastAPI package take a `tracer` from the host; in
those servers the `invoke_agent` span covers only the call of the `run_turn` hook.

## Record and replay

```ts
import {
  ReplayProvider,
  SessionRecorder,
  parseRecording,
  stringifyRecording,
} from '@foreman-ts/evals'

const recorder = new SessionRecorder({ name: 'weather' })
const provider = recorder.provider(new AnthropicProvider({ apiKey }))
// ... run the session, then:
await writeFile('recordings/weather.json', stringifyRecording(recorder.recording()))

const replay = new ReplayProvider(parseRecording(await readFile('recordings/weather.json', 'utf8')))
```

The recording format (version 1) has the provider requests, the chunks of each answer, and
the session events. `ReplayProvider` plays a recording with no network and no key. The
[live demo](https://joegaudet.com/foreman/guide/demo) uses it.

## Evals

```ts
import { formatReport, maxCostUsd, runEvals, textContains, toolCalled } from '@foreman-ts/evals'

const report = await runEvals({
  provider: new ReplayProvider(recording),
  model: 'claude-sonnet-5-5',
  config: { tools },
  cases: [
    {
      name: 'weather',
      input: 'Weather in Oslo?',
      checks: [textContains('sunny'), toolCalled('weather', { city: 'Oslo' }), maxCostUsd(0.01)],
    },
  ],
})
console.log(formatReport(report))
```

The eval runner is a library. There is no `foreman eval` command and no LLM judge yet.

## Cost

Each `usage` event has the cost of its request. A `LoopAgent` uses its `price`, or the entry of
its model in `MODEL_PRICES` (Anthropic list prices only). `price: null` turns the cost off.
The Node server keeps totals in `server.costs`, a `CostTracker`:

```ts
server.costs.session(sessionId) // { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, costUsd, requests }
server.costs.user(principal.id)
server.costs.agent(agentId)
server.costs.total()
```

The totals stay in memory. Give `new CostTracker({ onCost: entry => save(entry) })` to keep
each entry. The protocol has no cost field for a session yet; each turn has `usage` and
`costUsd`.
