import { expect, it } from 'vitest'
import type { ApprovalRequest } from '@foreman-ts/core'
import { ClaudeAgent } from '../../src/claude.ts'

// One turn of the Claude Agent SDK with a Foreman tool that asks for an approval. It runs the
// real Claude Code with its own login or ANTHROPIC_API_KEY, so it costs tokens.
if (!process.env['FOREMAN_LIVE_CLAUDE'])
  throw new Error('Set FOREMAN_LIVE_CLAUDE=1 to run the live Claude Agent SDK test.')

it('calls a Foreman tool through the SDK MCP server, with an approval', async () => {
  const asked: ApprovalRequest[] = []
  const agent = new ClaudeAgent({
    name: 'live',
    options: { maxTurns: 4, tools: [] },
    tools: [
      {
        name: 'crew_size',
        description: 'Gives the number of people in the crew.',
        inputSchema: { type: 'object', properties: {} },
        approval: 'ask',
        run: () => 7,
      },
    ],
  })
  let state = ''
  let text = ''
  for await (const event of agent.run(
    {
      turnId: `live-${Date.now()}`,
      history: [
        {
          role: 'user',
          content: [{ type: 'text', text: 'Use the crew_size tool, then say the number.' }],
        },
      ],
    },
    {
      approve: async request => {
        asked.push(request)
        return { approved: true }
      },
    },
  )) {
    if (event.type === 'text-delta') text += event.text
    if (event.type === 'done') state = event.result.state
  }
  expect(state).toBe('done')
  expect(asked.map(request => request.name)).toEqual(['crew_size'])
  expect(text).toContain('7')
})
