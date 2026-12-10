# MCP

`@foreman-ts/agent-mcp` has three parts, on `@modelcontextprotocol/sdk`:

- The MCP client: the tools, prompts and resources of an MCP server.
- `agentMcpServer`: an MCP server that serves a Foreman agent as one tool.
- `McpAgent`: a Foreman `Agent` on the agent tool of an MCP server.

The main entry runs in a browser too, with the Streamable HTTP transport. The Node entry
`@foreman-ts/agent-mcp/node` adds the stdio transport: `stdioTransport`, and `connectMcp` and
`createTransport` with a `stdio` config (ADR 0192). The samples on this page use the Node entry.

## Connect to an MCP server

`connectMcp(config, options)` takes the attributes of an `mcp-server` resource of the registry.

```ts
import { connectMcp } from '@foreman-ts/agent-mcp/node'
import type { McpServerConfig } from '@foreman-ts/agent-mcp/node'

const files: McpServerConfig = {
  name: 'files',
  transport: 'stdio',
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'],
  url: null,
}
const client = await connectMcp(files)
const handlers = await client.toolHandlers()
```

| Option                 | Transport         | What it does                                                                    |
| ---------------------- | ----------------- | ------------------------------------------------------------------------------- |
| `env`, `cwd`, `stderr` | `stdio`           | The process of the server. The default `env` has the safe variables of the SDK. |
| `fetch`, `headers`     | `streamable-http` | The requests to the server.                                                     |
| `info`                 | Both              | The name and the version of the client.                                         |
| `elicit`               | Both              | Answers the elicitations of the server.                                         |

A Streamable HTTP server has a `url`:

```ts
const docs: McpServerConfig = {
  name: 'docs',
  transport: 'streamable-http',
  url: 'https://mcp.example.com/mcp',
  command: null,
  args: [],
}
const web = await connectMcp(docs, {
  headers: { authorization: `Bearer ${token}` },
})
```

`McpClient.connect(transport)` takes any transport of the SDK, as `InMemoryTransport` in a test.

| Method                                   | What it gives                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `listTools()`                            | `{ name, description, inputSchema }` of each tool.                      |
| `callTool(name, args)`                   | `{ ok, text, structured, content }`. `ok` is false for an error result. |
| `listPrompts()`, `getPrompt(name, args)` | The prompts, and the messages of one prompt.                            |
| `listResources()`, `readResource(uri)`   | The resources, and the content of one resource.                         |
| `providerTools()`                        | The tools as `ProviderTool` values.                                     |
| `toolHandlers()`                         | A handler for each tool. It fits the `tools` option of the Node server. |
| `close()`                                | Closes the connection.                                                  |

The tool names of `providerTools()` and `toolHandlers()` are `<server>__<tool>`
(`mcpToolName`), so the registry accepts them. See [tool execution](../features/tool-execution.md).
A protocol error throws `McpError`.

## Serve a Foreman agent

`agentMcpServer(agent, options)` gives an MCP server with one tool that runs a turn of the
agent. Connect it to a transport of the SDK:

```ts
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { agentMcpServer } from '@foreman-ts/agent-mcp/node'

const server = agentMcpServer(agent, {
  toolName: 'ask_helper',
  description: 'Answers questions.',
})
await server.connect(new StdioServerTransport())
```

- The tool takes `prompt` and an optional `history` (`{ role, text }` items). It gives the
  answer as text and as structured content (`{ state, text }`). A failed turn gives an error
  result.
- When the client asks for progress, each text piece goes out as a progress notification.
- A cancel of the client stops the turn.
- When the client can elicit, an `ask` tool of the agent sends a form elicitation with an
  empty schema. Its `_meta` has the call under `foreman/tool-call` (`TOOL_CALL_META`).
  `accept` approves the call. Without the elicitation capability, the call is denied
  (`no-approver`).

## A remote agent over MCP

`McpAgent` calls the agent tool of an MCP server, as a tool that `agentMcpServer` serves. It
passes the agent contract suite on `agentMcpServer` of a `ScriptedAgent`.

```ts
import { McpAgent, connectMcp } from '@foreman-ts/agent-mcp/node'

const remote = new McpAgent({
  name: 'helper',
  tool: 'ask_helper',
  connect: options => connectMcp(helper, options),
})
```

- Each turn calls the tool with the last user text as `prompt` and the earlier text messages
  as `history`. The progress notifications give the text. An error result fails the turn.
- The signal of the turn cancels the call, so the server stops the remote turn.
- The connection stays open between turns. `close()` closes it. One `McpAgent` runs one turn
  at a time.

| Elicitation of the server              | Answer                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| It has `foreman/tool-call` in `_meta`  | The `approve` function of the run. An approved call gets a short ok result: the remote agent keeps the real result. |
| A form, with `elicit` in the config    | `elicit(request, signal)`.                                                                                          |
| A form, with `form` in the run         | A form step of the turn. A submitted form answers `accept` with the values, else `decline`.                         |
| A URL, or a form with neither function | `decline`.                                                                                                          |
