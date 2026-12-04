// An MCP server for the tests: two tools (one in two pages), a prompt and a resource. It uses
// the low-level Server of the SDK, so it needs no schema library.
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'

const TOOLS = [
  {
    name: 'add',
    description: 'Adds two numbers.',
    inputSchema: {
      type: 'object' as const,
      properties: { a: { type: 'number' }, b: { type: 'number' } },
      required: ['a', 'b'],
    },
  },
  {
    name: 'fail',
    description: 'Always fails.',
    inputSchema: { type: 'object' as const },
  },
]

export function makeServer(): Server {
  const server = new Server(
    { name: 'test-server', version: '1.0.0' },
    { capabilities: { tools: {}, prompts: {}, resources: {} } },
  )
  // Two pages, so the client must follow the cursor.
  server.setRequestHandler(ListToolsRequestSchema, request =>
    request.params?.cursor === 'page-2'
      ? { tools: TOOLS.slice(1) }
      : { tools: TOOLS.slice(0, 1), nextCursor: 'page-2' },
  )
  server.setRequestHandler(CallToolRequestSchema, request => {
    const args = request.params.arguments ?? {}
    if (request.params.name === 'add')
      return {
        content: [{ type: 'text', text: String(Number(args['a']) + Number(args['b'])) }],
        structuredContent: { sum: Number(args['a']) + Number(args['b']) },
      }
    return { content: [{ type: 'text', text: 'It broke.' }], isError: true }
  })
  server.setRequestHandler(ListPromptsRequestSchema, () => ({
    prompts: [
      {
        name: 'review',
        description: 'Reviews code.',
        arguments: [{ name: 'language', description: 'The language.', required: true }],
      },
    ],
  }))
  server.setRequestHandler(GetPromptRequestSchema, request => ({
    description: 'Reviews code.',
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text: `Review this ${request.params.arguments?.['language'] ?? 'code'}.`,
        },
      },
    ],
  }))
  server.setRequestHandler(ListResourcesRequestSchema, () => ({
    resources: [{ uri: 'memo://readme', name: 'readme', mimeType: 'text/plain' }],
  }))
  server.setRequestHandler(ReadResourceRequestSchema, request => ({
    contents: [{ uri: request.params.uri, mimeType: 'text/plain', text: 'Read me.' }],
  }))
  return server
}
