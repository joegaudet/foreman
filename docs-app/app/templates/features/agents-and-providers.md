# Agents and providers

Foreman has two seams for a model or an agent:

- A **`Provider`** streams the answer of a model to one `ProviderRequest` as `ProviderChunk`s:
  `text-delta`, `tool-call`, `usage`, `finish` and `error`. The contract is in
  `@foreman-ts/protocol`.
- An **`Agent`** runs turns and gives `AgentEvent`s. `LoopAgent` of `@foreman-ts/core` is the
  built-in agent: a loop over a `Provider`. The adapters of remote agents, SDKs and CLI agents
  implement `Agent` too.

## A loop agent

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
})
```

`agent.run({ turnId, history }, { signal, approve })` gives the events of one turn. The last
event is `done`, with the `TurnResult`. Each `machine` event is an event of the turn machine
or of a tool-call machine, so a server sends the same event over Dovetail.

One step is one request to the model. The turn has steps until the model stops calling tools,
a budget stops it, or it fails. A rate-limit error before the first token waits and tries
again (`retry`, default 2 retries from 1 s to 30 s).

## The providers

| Package                          | Class               | What it calls                                                |
| -------------------------------- | ------------------- | ------------------------------------------------------------ |
| `@foreman-ts/provider-anthropic` | `AnthropicProvider` | The Messages API, with cache breakpoints                     |
| `@foreman-ts/provider-openai`    | `OpenAIProvider`    | Chat completions of OpenAI and each OpenAI-compatible server |
| `@foreman-ts/provider-ollama`    | `OllamaProvider`    | The native Ollama API, with pull, list and keep-alive        |
| `@foreman-ts/provider-webllm`    | `WebLLMProvider`    | WebLLM in the browser, on WebGPU                             |

Each provider uses `fetch` and no SDK, so it runs in Node and in a browser. Each one takes a
`fetch` option, so a test can give `RecordedFetch` of `@foreman-ts/test-support`.

```ts
import { OPENAI_COMPATIBLE_BASE_URLS, OpenAIProvider } from '@foreman-ts/provider-openai'

const openrouter = new OpenAIProvider({
  name: 'openrouter',
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: OPENAI_COMPATIBLE_BASE_URLS.openrouter,
  headers: { 'X-Title': 'My app' },
})
```

An HTTP error, an error in the stream and a stream that stops early become an `error` chunk and
a `finish` chunk with the reason `error`. They do not throw.

## Agents on the server

The Node server makes the core `Agent` of each agent resource with the `agents` option.
`loopAgents` makes a `LoopAgent` with the provider of the agent and the secret of its
`credentialRef`. See [the Node server](../servers/node.md).

## Other agents

- [Open-weight models](open-weight-models.md): Ollama, vLLM, llama.cpp, hosted open models
  and WebLLM.
- [Agent protocols and SDKs](agent-protocols.md): AG-UI, A2A, MCP, and the Claude Agent SDK,
  the Vercel AI SDK, LangGraph and the OpenAI Agents SDK.
- [CLI agents](cli-agents.md): Claude Code, Codex and Gemini CLI over ACP or stdio.

## Write an adapter

An adapter implements `Agent` with `runAgentTurn`. `AgentTurn` drives the turn machine and one
tool-call machine for each call:

```ts
import { runAgentTurn } from '@foreman-ts/core'
import type { Agent, RunOptions, TurnInput } from '@foreman-ts/core'

class EchoAgent implements Agent {
  readonly name = 'echo'
  run(input: TurnInput, options: RunOptions = {}) {
    return runAgentTurn(input, options, {}, async function* (turn) {
      yield* turn.text('You said: ')
      yield* turn.usage({ inputTokens: 10, outputTokens: 4 })
    })
  }
}
```

Run the agent contract suite of `@foreman-ts/core/contract` on each adapter. See
[testing](../testing/index.md).
