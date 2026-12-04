import { expect, it } from 'vitest'
import { AgUiAgent } from '../../src/index.ts'

// One turn on a real AG-UI server. Run it with AG_UI_URL, for example
// AG_UI_URL=http://localhost:8000/agent (an AG-UI server of LangGraph, Mastra or CrewAI).
const url = process.env['AG_UI_URL']
if (!url) throw new Error('Set AG_UI_URL to run the live AG-UI test.')

it('answers one turn on a live AG-UI server', async () => {
  const agent = new AgUiAgent({ name: 'live', url })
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
