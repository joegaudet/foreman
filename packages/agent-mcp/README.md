# @foreman-ts/agent-mcp

MCP for Foreman, with `@modelcontextprotocol/sdk`: the MCP client (the tools, prompts and
resources of an MCP server, over stdio or Streamable HTTP), and the MCP server of a Foreman
agent (see "Serve an agent").

```ts
import { connectMcp } from '@foreman-ts/agent-mcp'

// The attributes of an `mcp-server` resource of the registry.
const client = await connectMcp({
  name: 'files',
  transport: 'stdio',
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'],
  url: null,
})

await client.listTools() // [{ name, description, inputSchema }]
await client.callTool('read_file', { path: '/tmp/a.txt' }) // { ok, text, structured?, content }
await client.listPrompts()
await client.getPrompt('review', { language: 'Ruby' }) // { description, messages }
await client.listResources()
await client.readResource('file:///tmp/a.txt')
await client.close()
```

- `connectMcp(config, options)` starts a stdio server (`command`, `args`, and `env`, `cwd`,
  `stderr` in the options) or connects to a Streamable HTTP server (`url`, and `fetch` and
  `headers` in the options).
- **Browser and Node.** The stdio transport starts a child process, so it needs Node.
  `@foreman-ts/agent-mcp/node` has it. In Node, `@foreman-ts/agent-mcp` gives the Node entry
  too (the `node` export condition), so an old import keeps stdio. In a browser (or another
  bundle with no `node` condition), the main entry has no stdio: `connectMcp` and
  `createTransport` throw `McpError` for a stdio config (ADR 0192). Use
  `@foreman-ts/agent-mcp/node` in a Node file when the bundler does not set `node`.
- `McpClient.connect(transport)` takes any transport of the SDK, as `InMemoryTransport` in a
  test.
- The lists follow the cursor of each page.
- `callTool` gives `ok: false` when the server marks the result as an error, and throws
  `McpError` on a protocol error.
- `providerTools()` gives the tools as `ProviderTool` values, and `toolHandlers()` gives a
  handler for each tool. Their names are `<server>__<tool>` (`mcpToolName`), so the registry
  accepts them. The handlers fit the `tools` option of the Node server:

```ts
const server = createForemanServer({ authenticate, tools: await client.toolHandlers() })
```

The tests use an in-process MCP server: `InMemoryTransport`, the web-standard Streamable HTTP
server transport with the `fetch` of the test, and a stdio child process. They need no network.

## Serve an agent

`agentMcpServer(agent, options)` gives an MCP server with one tool that runs a turn of a
Foreman agent (ADR 0047). Connect it to a transport of the SDK:

```ts
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { agentMcpServer } from '@foreman-ts/agent-mcp'

await agentMcpServer(agent, { toolName: 'ask_helper', description: 'Answers questions.' }).connect(
  new StdioServerTransport(),
)
```

- The tool takes `prompt` and an optional `history` (`{ role, text }` items). It gives the
  answer as text and as structured content (`{ state, text }`). A failed turn gives an error
  result.
- When the client asks for progress, each text piece goes out as a progress notification.
- A cancel of the client aborts the signal of the turn.
- When the client can elicit, an `ask` tool of the agent sends an elicitation to the client.
  Its `_meta` has the tool call under `foreman/tool-call`. `accept` approves the call. Without
  the elicitation capability, the call is denied (`no-approver`).
- The agent has a structural type (`ServableAgent`): each core `Agent` fits it.

## A remote agent over MCP

`McpAgent` is a Foreman `Agent` on the agent tool of an MCP server (ADR 0151). It passes the
agent contract suite.

```ts
import { McpAgent, connectMcp } from '@foreman-ts/agent-mcp'

const agent = new McpAgent({
  name: 'helper',
  tool: 'ask_helper',
  connect: options => connectMcp(serverConfig, options),
  elicit: async request => ({ action: 'accept', content: await askForm(request) }),
})
```

- Each turn calls the tool with the last user text as `prompt` and the earlier text messages
  as `history`. The progress messages give the text. An error result fails the turn.
- An elicitation with a `foreman/tool-call` in `_meta` goes to the `approve` function of the
  run, as an approval of a remote call. A form elicitation goes to `elicit` when it is
  given; else it is a form step of the turn (the `form` function of the run, ADR 0158). With
  neither, the agent declines it.
- The signal of the turn cancels the call of the tool, so the server stops the remote turn.
- `close()` closes the connection. The next turn connects again.
