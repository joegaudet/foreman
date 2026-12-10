# Agents and providers

Foreman has two seams for a model or an agent:

- A **`Provider`** streams the answer of a model to one `ProviderRequest` as `ProviderChunk`s:
  `text-delta`, `thinking-delta`, `thinking-signature`, `tool-call`, `usage`, `finish` and
  `error`. The contract is in `@foreman-ts/protocol`.
- An **`Agent`** runs turns and gives `AgentEvent`s. `LoopAgent` of `@foreman-ts/core` is the
  built-in agent: a loop over a `Provider`. The adapters of remote agents, SDKs and CLI agents
  implement `Agent` too.

A provider gives each failure as an `error` chunk and a `finish` chunk with the reason
`error`. It throws only when the signal aborts.

## A loop agent

```ts
import { Budget, LoopAgent, MemoryOutputStore } from '@foreman-ts/core'

const agent = new LoopAgent({
  name: 'helper',
  provider,
  model: 'claude-sonnet-4-6',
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

`provider` is one of the providers below. `agent.run({ turnId, history }, { signal, approve })`
gives the events of one turn. The last event is `done`, with the `TurnResult`. Each `machine`
event is an event of the turn machine or of a tool-call machine, so a server sends the same
event over Dovetail.

One step is one request to the model. The turn has steps until the model stops calling tools,
a budget stops it, or it fails. An error with `retryAfterMs` before the first output waits and
tries again (`retry`, default 2 retries from 1 s to 30 s). For `trim` and `budgets`, see
[the token economy](token-economy.md).

## Providers and adapters

| Page                                   | Package                          | What it calls                                                 |
| -------------------------------------- | -------------------------------- | ------------------------------------------------------------- |
| [Anthropic](../providers/anthropic.md) | `@foreman-ts/provider-anthropic` | The Messages API                                              |
| [OpenAI](../providers/openai.md)       | `@foreman-ts/provider-openai`    | Chat completions of OpenAI and each OpenAI-compatible server  |
| [Ollama](../providers/ollama.md)       | `@foreman-ts/provider-ollama`    | The native Ollama API                                         |
| [WebLLM](../providers/webllm.md)       | `@foreman-ts/provider-webllm`    | WebLLM in the browser, on WebGPU                              |
| [AG-UI](../agents/ag-ui.md)            | `@foreman-ts/agent-ag-ui`        | An agent with an AG-UI endpoint                               |
| [A2A](../agents/a2a.md)                | `@foreman-ts/agent-a2a`          | A remote agent over A2A                                       |
| [MCP](../agents/mcp.md)                | `@foreman-ts/agent-mcp`          | The tools of an MCP server, and an MCP server for an agent    |
| [Agent SDKs](../agents/agent-sdks.md)  | `@foreman-ts/agent-sdk`          | The Claude Agent SDK, the AI SDK, LangGraph and OpenAI Agents |
| [CLI agents](../agents/cli-agents.md)  | `@foreman-ts/agent-acp`          | Claude Code, Codex and Gemini CLI over ACP or stdio           |

Each provider takes a `fetch` option, so a test can give `RecordedFetch` of
`@foreman-ts/test-support`.

## Agents on the server

The Node server makes the core `Agent` of each agent resource with the `agents` option.
`loopAgents` makes a `LoopAgent` with the provider of the agent and the secret of its
`credentialRef`. See [the Node server](../servers/node.md).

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
