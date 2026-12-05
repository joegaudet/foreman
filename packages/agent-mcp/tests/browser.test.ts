// The main entry must load in a browser: it must not load the stdio transport of the MCP SDK,
// which needs `node:child_process` (ADR 0192).
import { describe, expect, it, vi } from 'vitest'
import type { McpServerConfig } from '../src/index.ts'

vi.mock('@modelcontextprotocol/sdk/client/stdio.js', () => {
  throw new Error('The main entry loaded the stdio transport.')
})

const stdio: McpServerConfig = {
  name: 'local',
  transport: 'stdio',
  url: null,
  command: 'node',
  args: [],
}

describe('the main entry', () => {
  it('loads without the stdio transport', async () => {
    const mcp = await import('../src/index.ts')
    expect(typeof mcp.McpAgent).toBe('function')
    expect(typeof mcp.connectMcp).toBe('function')
  })

  it('refuses a stdio server, and names the Node entry', async () => {
    const { McpError, createTransport } = await import('../src/index.ts')
    expect(() => createTransport(stdio)).toThrow(McpError)
    expect(() => createTransport(stdio)).toThrow('@foreman-ts/agent-mcp/node')
  })
})
