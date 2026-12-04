// The samples of agents/mcp.md (ADR 0181). The samples use `@foreman-ts/agent-mcp/node`, the
// Node entry with the stdio transport of the MCP SDK (ADR 0192), so this file is for Node:
// `ember-tsc` type-checks it, and nothing runs it. The package tests run the same code
// (packages/agent-mcp/tests).
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { McpAgent, agentMcpServer, connectMcp } from '@foreman-ts/agent-mcp/node'
import type { McpServerConfig } from '@foreman-ts/agent-mcp/node'
import type { Agent } from '@foreman-ts/core'

declare const token: string
declare const agent: Agent

const files: McpServerConfig = {
  name: 'files',
  transport: 'stdio',
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'],
  url: null,
}
const client = await connectMcp(files)
const handlers = await client.toolHandlers()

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

const server = agentMcpServer(agent, {
  toolName: 'ask_helper',
  description: 'Answers questions.',
})
await server.connect(new StdioServerTransport())

const helper: McpServerConfig = {
  name: 'helper',
  transport: 'stdio',
  command: 'node',
  args: ['helper-server.js'],
  url: null,
}
const remote = new McpAgent({
  name: 'helper',
  tool: 'ask_helper',
  connect: options => connectMcp(helper, options),
})

export { handlers, remote, web }
