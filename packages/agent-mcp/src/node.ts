// The Node entry of `@foreman-ts/agent-mcp` (ADR 0192): the main entry, plus the stdio transport
// of the MCP SDK, which starts a child process. In Node, `@foreman-ts/agent-mcp` gives this file
// too (the `node` condition of the exports), so old imports keep stdio.
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import * as client from './client'
import type { McpClient, McpConnectOptions, McpServerConfig, StdioTransportFactory } from './client'

export * from './index'

/** Starts the command of a stdio config as a child process. */
export const stdioTransport: StdioTransportFactory = (config, options) =>
  new StdioClientTransport({
    command: config.command,
    args: config.args,
    ...(options.env === undefined ? {} : { env: options.env }),
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    ...(options.stderr === undefined ? {} : { stderr: options.stderr }),
  })

/** The transport of an MCP server config: stdio or Streamable HTTP. */
export function createTransport(
  config: McpServerConfig,
  options: McpConnectOptions = {},
): Transport {
  return client.createTransport(config, options, stdioTransport)
}

/** Connects to the MCP server of a config, over stdio or Streamable HTTP. */
export function connectMcp(
  config: McpServerConfig,
  options: McpConnectOptions = {},
): Promise<McpClient> {
  return client.connectMcp(config, options, stdioTransport)
}
