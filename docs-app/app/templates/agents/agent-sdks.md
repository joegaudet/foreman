# Agent SDKs

`@foreman-ts/agent-sdk` runs the agents of four SDKs as Foreman agents. Each SDK has its own
subpath and is an optional peer dependency: install only the SDK that you use. Each adapter
takes the SDK object, so you configure the SDK as usual. Each adapter passes the agent
contract suite.

| Subpath                               | SDK                              | Agent               |
| ------------------------------------- | -------------------------------- | ------------------- |
| `@foreman-ts/agent-sdk/claude`        | `@anthropic-ai/claude-agent-sdk` | `ClaudeAgent`       |
| `@foreman-ts/agent-sdk/ai`            | `ai` (Vercel AI SDK agents)      | `AiSdkAgent`        |
| `@foreman-ts/agent-sdk/langgraph`     | `@langchain/langgraph-sdk`       | `LangGraphAgent`    |
| `@foreman-ts/agent-sdk/openai-agents` | `@openai/agents`                 | `OpenAIAgentsAgent` |

Each SDK runs its own tools and keeps its own permission rules. The turn shows each tool call
and its result.

## Foreman tools

Give Foreman tools (for example the tools of the registry) to `tools`, and the SDK agent can
call them. Each call runs here, with the argument check, the approval policy and the `approve`
function of the run.

```ts
import { ToolLoopAgent } from 'ai'
import { AiSdkAgent } from '@foreman-ts/agent-sdk/ai'

const agent = new AiSdkAgent({
  name: 'helper',
  agent: tools => new ToolLoopAgent({ model, tools }),
  tools: [weatherTool],
})
```

| Adapter             | How the SDK gets the Foreman tools                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `AiSdkAgent`        | `agent` is a function that gets a tool set for each turn.                                                             |
| `OpenAIAgentsAgent` | The adapter runs `agent.clone()` with the Foreman tools as more function tools.                                       |
| `ClaudeAgent`       | An in-process MCP server `foreman` (`mcp__foreman__<tool>`), in `allowedTools`. It needs `@modelcontextprotocol/sdk`. |
| `LangGraphAgent`    | `input.tools` of each run, as OpenAI function definitions.                                                            |

A failed or denied call is an error for the model.

## Claude Agent SDK

The SDK starts Claude Code, so `ClaudeAgent` runs in Node.

```ts
import { ClaudeAgent } from '@foreman-ts/agent-sdk/claude'

const claude = new ClaudeAgent({
  name: 'coder',
  options: { cwd: '/repo', model: 'claude-sonnet-4-5' },
  tools: [weatherTool],
})
```

The result gives the usage and the cost. The SDK takes one prompt, so the earlier history goes
in front of the last message as a transcript. Subagent messages are not part of the turn.

## LangGraph

`LangGraphAgent` runs a graph on a LangGraph server.

```ts
import { LangGraphAgent } from '@foreman-ts/agent-sdk/langgraph'

const graph = new LangGraphAgent({
  name: 'graph',
  apiUrl: 'http://localhost:2024',
  assistantId: 'agent',
  tools: [weatherTool],
})
```

| Option                      | Default | What it does                                                                                                                |
| --------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| `apiUrl`, `apiKey`, `fetch` | None    | The client of the SDK. `client` takes a client that you made.                                                               |
| `assistantId`               | None    | The graph to run.                                                                                                           |
| `threadId`                  | None    | A thread keeps the history, and each run gets the new message. Without it, each run is stateless and gets the full history. |
| `tools`                     | `[]`    | Foreman tools, sent as `input.tools`.                                                                                       |
| `maxRuns`                   | 8       | The most runs in one turn.                                                                                                  |

The graph must bind `input.tools` to its model, and end the run at a call of one of them. The
adapter then runs the call here and starts a new run with the result. Each run asks for
`onDisconnect: 'cancel'`, so a stop of the turn stops the run on the server.

## Stop

The signal of the turn aborts the SDK: the `AbortController` of `query`, the `abortSignal` of
the AI SDK, the `signal` of the OpenAI Agents runner, and the stream of a LangGraph run. A
stop while a Foreman tool waits for an approval cancels the turn at once.
