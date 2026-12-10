import { expect, it } from 'vitest'
import { A2AAgent } from '../../src/index.ts'

// One turn on a real A2A agent. Run it with A2A_URL, the base URL of the agent (its card is at
// <A2A_URL>/.well-known/agent-card.json).
const url = process.env['A2A_URL']
if (!url) throw new Error('Set A2A_URL to run the live A2A test.')

it('answers one turn on a live A2A agent', async () => {
  const agent = new A2AAgent({ name: 'live', url, contextId: `live-${Date.now()}` })
  let state = ''
  let text = ''
  for await (const event of agent.run({
    turnId: `live-${Date.now()}`,
    history: [{ role: 'user', content: [{ type: 'text', text: 'Say hello in one word.' }] }],
  })) {
    if (event.type === 'text-delta') text += event.text
    if (event.type === 'done') state = event.result.state
  }
  expect(state).toBe('done')
  expect(text).not.toBe('')
})
