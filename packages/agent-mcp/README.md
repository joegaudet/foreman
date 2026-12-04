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
- The turn has no `approve` function, so an `ask` tool of the agent is denied.
- The agent has a structural type (`ServableAgent`): each core `Agent` fits it, and this
  package does not depend on `@foreman-ts/core`.
