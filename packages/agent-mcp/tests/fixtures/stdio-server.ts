// The test MCP server over stdio. The stdio test starts it with Node (type stripping).
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { makeServer } from './server.ts'

await makeServer().connect(new StdioServerTransport())
