# @foreman-ts/agent-mcp

MCP for Foreman. This version has the MCP client: the tools, prompts and resources of an MCP
server, over stdio or Streamable HTTP. It uses `@modelcontextprotocol/sdk`. The MCP server part
(an agent as an MCP server) comes in milestone M7.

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
