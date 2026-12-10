# @foreman-ts/agent-sdk

Foreman agents on agent SDKs (ADR 0004, ADR 0044). Each SDK has its own subpath, and each SDK is
an optional peer dependency: install only the SDK that you use. Each adapter takes the SDK
object, so you configure the SDK as usual.

| Subpath                               | SDK                              | Agent               |
| ------------------------------------- | -------------------------------- | ------------------- |
| `@foreman-ts/agent-sdk/claude`        | `@anthropic-ai/claude-agent-sdk` | `ClaudeAgent`       |
| `@foreman-ts/agent-sdk/ai`            | `ai` (Vercel AI SDK agents)      | `AiSdkAgent`        |
| `@foreman-ts/agent-sdk/langgraph`     | `@langchain/langgraph-sdk`       | `LangGraphAgent`    |
| `@foreman-ts/agent-sdk/openai-agents` | `@openai/agents`                 | `OpenAIAgentsAgent` |

```ts
import { ClaudeAgent } from '@foreman-ts/agent-sdk/claude'
import { AiSdkAgent } from '@foreman-ts/agent-sdk/ai'
import { LangGraphAgent } from '@foreman-ts/agent-sdk/langgraph'
import { OpenAIAgentsAgent } from '@foreman-ts/agent-sdk/openai-agents'

const claude = new ClaudeAgent({
  name: 'coder',
  options: { cwd: '/repo', model: 'claude-sonnet-4-5' },
})
const vercel = new AiSdkAgent({ name: 'helper', agent: new ToolLoopAgent({ model, tools }) })
const graph = new LangGraphAgent({
  name: 'graph',
  apiUrl: 'http://localhost:2024',
  assistantId: 'agent',
})
const openai = new OpenAIAgentsAgent({
  name: 'triage',
  agent: new Agent({ name: 'Triage', tools }),
})
```

Each SDK runs its own tools. The turn gets each tool call and its result as events, and the
tool-call machine goes to `succeeded` or `failed`. The SDKs keep their own permission rules.

## Foreman tools

Give `tools` (Foreman `Tool` objects, for example the tools of the registry) to an adapter, and
the SDK agent can call them. Each call runs here, through the tool router of the turn: the
argument check, the approval policy and the `approve` function of the run (ADR 0154, ADR 0155).

| Adapter             | How the SDK gets the Foreman tools                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `AiSdkAgent`        | `agent: tools => new ToolLoopAgent({ model, tools })`: a tool set for each turn.               |
| `OpenAIAgentsAgent` | `agent.clone({ tools: [...agent.tools, ...foremanTools] })` for each turn.                     |
| `ClaudeAgent`       | An in-process SDK MCP server `foreman` (`mcp__foreman__<tool>`), in `allowedTools`.            |
| `LangGraphAgent`    | `input.tools` of the run. The graph ends its run at a Foreman call; a new run gets the result. |

The Claude adapter needs `@modelcontextprotocol/sdk` (a peer dependency of the Claude Agent
SDK). A LangGraph graph must bind `input.tools` to its model and route a call of one of them to
the end of the run, not to its own tool node. `maxRuns` (default 8) limits the runs of a turn.

**Stop.** The signal of the turn aborts the SDK: the `AbortController` of `query`, the
`abortSignal` of the AI SDK, the `signal` of the runner, and the stream of a LangGraph run with
`onDisconnect: 'cancel'`, so the server stops the run. A stop while a Foreman tool waits for an
approval cancels the turn at once.

- **Claude Agent SDK.** `query` runs with `includePartialMessages` and an `AbortController`
  that the signal aborts. The stream events give the text. The tool use and tool result blocks
  give the calls. The result gives the usage and the cost (`total_cost_usd`). An error result
  fails the turn. Subagent messages are not part of the turn. The SDK takes one prompt, so the
  earlier history goes in front of the last message as a transcript.
- **Vercel AI SDK.** `agent.stream({ messages, abortSignal })` gets the history as model
  messages. The full stream gives the text, the calls (`tool-call`, `tool-result`,
  `tool-error`), the usage of each step and the errors.
- **LangGraph.** `client.runs.stream` with the `messages-tuple` stream mode. With no
  `threadId`, the run is stateless and gets the full history. With a `threadId`, the graph
  keeps the history and gets the new message.
- **OpenAI Agents SDK.** `runner.run(agent, items, { stream: true, signal })`. The text deltas,
  the `tool_called` and `tool_output` items, and the usage of each response give the events.

The tests need no network and no key:

- The Claude tests play recordings of SDK messages (`recordings/claude/`) through a fake
  `query`. The recordings follow the documented message types of the SDK. They do not come
  from a live Claude Code run.
- The AI SDK tests run a real `ToolLoopAgent` on `MockLanguageModelV4` of `ai/test`.
- The LangGraph tests run the real `Client` of the SDK on `RecordedFetch`. The recordings
  (`recordings/langgraph/`) follow the documented stream format. They do not come from a live
  LangGraph server.
- The OpenAI Agents tests run a real `Runner` on a fake `Model`.
