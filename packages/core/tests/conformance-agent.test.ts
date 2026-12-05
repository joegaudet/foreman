import { describe, expect, it } from 'vitest'
import type { ProviderMessage } from '@foreman-ts/protocol'
import type { AgentEvent, TurnResult } from '../src/index.ts'
import { CONFORMANCE_ASK_TOOL, conformanceAgent } from '../src/contract.ts'

const input = {
  turnId: 't1',
  history: [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }] as ProviderMessage[],
}

async function run(
  agentEvents: AsyncIterable<AgentEvent>,
  onEvent: (event: AgentEvent) => void = () => {},
): Promise<{ events: AgentEvent[]; result: TurnResult }> {
  const events: AgentEvent[] = []
  for await (const event of agentEvents) {
    events.push(event)
    onEvent(event)
  }
  const last = events.at(-1)
  if (last?.type !== 'done') throw new Error('no done event')
  return { events, result: last.result }
}

const turnEvents = (events: AgentEvent[]) =>
  events.flatMap(e => (e.type === 'machine' && e.machine === 'turn' ? [e.event] : []))

describe('conformanceAgent', () => {
  it('wait: goes to streaming, then waits until a stop', async () => {
    const controller = new AbortController()
    const { events, result } = await run(
      conformanceAgent('agent-1', 'wait').run(input, { signal: controller.signal }),
      event => {
        if (event.type === 'machine' && event.event === 'stream') controller.abort()
      },
    )
    expect(turnEvents(events)).toEqual(['stream', 'cancel'])
    expect(result.state).toBe('cancelled')
  })

  it('reply: writes one assistant message with a thinking part and the text ok', async () => {
    const { result } = await run(conformanceAgent('agent-1', 'reply').run(input))
    expect(result.state).toBe('done')
    expect(result.messages).toEqual([
      {
        id: 't1-m1',
        message: {
          role: 'assistant',
          content: [
            { type: 'thinking', text: 'conformance', signature: 'conformance' },
            { type: 'text', text: 'ok' },
          ],
        },
      },
    ])
  })

  it('ask: calls conformance-ask with {}, and with an approval the result is ok', async () => {
    const asked: string[] = []
    const { events, result } = await run(
      conformanceAgent('agent-1', 'ask').run(input, {
        approve: async request => {
          asked.push(request.name)
          return { approved: true }
        },
      }),
    )
    expect(asked).toEqual([CONFORMANCE_ASK_TOOL])
    expect(CONFORMANCE_ASK_TOOL).toBe('conformance-ask')
    expect(events.find(e => e.type === 'tool-call')).toMatchObject({
      name: 'conformance-ask',
      arguments: {},
    })
    expect(events.find(e => e.type === 'tool-result')).toMatchObject({
      outcome: { ok: true, value: 'ok' },
    })
    expect(result.state).toBe('done')
  })

  it('ask: a denial ends the turn too', async () => {
    const { result } = await run(
      conformanceAgent('agent-1', 'ask').run(input, {
        approve: async () => ({ approved: false }),
      }),
    )
    expect(result.state).toBe('done')
  })

  it('runs one turn for each run (the server makes one agent for each turn)', async () => {
    const agent = conformanceAgent('agent-1', 'reply')
    await run(agent.run(input))
    expect(() => agent.run({ ...input, turnId: 't2' })).toThrow()
  })

  it('refuses an unknown mode', () => {
    expect(() => conformanceAgent('agent-1', 'dance')).toThrow(
      'The conformance mode "dance" is not wait, reply or ask.',
    )
  })
})
