# Agent protocols and SDKs

Foreman runs remote agents and agent SDKs as Foreman agents. Each adapter implements the
`Agent` interface of `@foreman-ts/core` and passes the agent contract suite. The chat shows
their turns as it shows the turns of a `LoopAgent`.

## AG-UI

`AgUiAgent` of `@foreman-ts/agent-ag-ui` posts the run input and reads the SSE events with the
`HttpAgent` of `@ag-ui/client`.

```ts
import { AgUiAgent } from '@foreman-ts/agent-ag-ui'

const agent = new AgUiAgent({
  name: 'research',
  url: 'https://agents.example.com/research',
  headers: { authorization: `Bearer ${token}` },
  threadId: sessionId,
  tools: [weatherTool], // Foreman tools: AG-UI frontend tools
})
```

When the remote agent calls a Foreman tool, the adapter runs it here with the approval policy,
then starts a new run with the results (`maxRuns`, default 8). AG-UI interrupts are not done.

## A2A

`A2AAgent` of `@foreman-ts/agent-a2a` uses the client of `@a2a-js/sdk` (A2A 1.0).

```ts
import { A2AAgent } from '@foreman-ts/agent-a2a'

const agent = new A2AAgent({
  name: 'travel',
  url: 'https://agents.example.com', // the card is at /.well-known/agent-card.json
  contextId: input => sessionId,
})
```

A2A keeps the conversation of a context id on the remote side, so each turn sends only the
last user message. A2A has no tool calls in its protocol. An `input-required` task does not go
on in the next turn yet.

## MCP

`@foreman-ts/agent-mcp` has the MCP client and an MCP server for a Foreman agent.

```ts
import { connectMcp } from '@foreman-ts/agent-mcp'

const client = await connectMcp({
  name: 'files',
  transport: 'stdio',
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'],
  url: null,
})
const server = createForemanServer({ authenticate, tools: await client.toolHandlers() })
```

The tool names are `<server>__<tool>`. `listPrompts`, `getPrompt`, `listResources` and
`readResource` give the prompts and the resources.

`agentMcpServer(agent, options)` serves a Foreman agent as one MCP tool:

```ts
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { agentMcpServer } from '@foreman-ts/agent-mcp'

await agentMcpServer(agent, { toolName: 'ask_helper', description: 'Answers questions.' }).connect(
  new StdioServerTransport(),
)
```

The turn of the MCP tool has no `approve` function, so an `ask` tool of the agent is denied. MCP
elicitation for approvals is not done.

## Agent SDKs

`@foreman-ts/agent-sdk` has one subpath for each SDK. Each SDK is an optional peer dependency.
Each adapter takes the SDK object, so you configure the SDK as usual.

| Subpath                               | SDK                              | Agent               |
| ------------------------------------- | -------------------------------- | ------------------- |
| `@foreman-ts/agent-sdk/claude`        | `@anthropic-ai/claude-agent-sdk` | `ClaudeAgent`       |
| `@foreman-ts/agent-sdk/ai`            | `ai` (Vercel AI SDK agents)      | `AiSdkAgent`        |
| `@foreman-ts/agent-sdk/langgraph`     | `@langchain/langgraph-sdk`       | `LangGraphAgent`    |
| `@foreman-ts/agent-sdk/openai-agents` | `@openai/agents`                 | `OpenAIAgentsAgent` |

```ts
import { ClaudeAgent } from '@foreman-ts/agent-sdk/claude'
import { LangGraphAgent } from '@foreman-ts/agent-sdk/langgraph'

const claude = new ClaudeAgent({
  name: 'coder',
  options: { cwd: '/repo', model: 'claude-sonnet-4-5' },
})
const graph = new LangGraphAgent({
  name: 'graph',
  apiUrl: 'http://localhost:2024',
  assistantId: 'agent',
})
```

Each SDK runs its own tools and keeps its own permission rules. The turn shows each tool call
and its result. Foreman tools are not given to the SDKs yet.

## The recordings

The tests of the adapters need no network. The recordings of AG-UI, A2A, the Claude Agent SDK
and LangGraph are written from the documented formats. They do not come from live services.
