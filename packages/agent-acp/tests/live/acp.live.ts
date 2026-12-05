import { expect, it } from 'vitest'
import { AcpAgent } from '../../src/index.ts'

// Two turns on a real CLI agent over ACP, on one open session. Run it with ACP_COMMAND, for
// example ACP_COMMAND="npx -y @zed-industries/claude-code-acp" or ACP_COMMAND="gemini
// --experimental-acp".
const command = process.env['ACP_COMMAND']
if (!command) throw new Error('Set ACP_COMMAND to run the live ACP test.')
const [bin = '', ...args] = command.split(' ')

it('keeps the session of a live ACP agent between two turns', async () => {
  const agent = new AcpAgent({ name: 'live', command: bin, args, keepSession: true })
  const user = (text: string) => ({
    role: 'user' as const,
    content: [{ type: 'text' as const, text }],
  })
  const turn = async (turnId: string, text: string) => {
    let answer = ''
    let state = ''
    for await (const event of agent.run({ turnId, history: [user(text)] })) {
      if (event.type === 'text-delta') answer += event.text
      if (event.type === 'done') state = event.result.state
    }
    return { answer, state }
  }
  try {
    expect((await turn('live-1', 'Remember the word amber. Answer OK.')).state).toBe('done')
    const second = await turn('live-2', 'Which word did I ask you to remember?')
    expect(second.answer.toLowerCase()).toContain('amber')
  } finally {
    agent.close()
  }
})
