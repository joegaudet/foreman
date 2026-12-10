import { describe, expect, it } from 'vitest'
import { LoopAgent } from '@foreman-ts/core'
import type { AgentEvent, Provider, Tool, TurnResult } from '@foreman-ts/core'
import { FakeProvider } from '@foreman-ts/test-support'
import {
  ReplayProvider,
  SessionRecorder,
  parseRecording,
  stringifyRecording,
} from '../src/index.ts'

const weather: Tool = {
  name: 'weather',
  description: 'Gives the weather of a city.',
  inputSchema: { type: 'object', properties: { city: { type: 'string' } } },
  run: args => `Sunny in ${String(args.city)}.`,
}

async function turn(provider: Provider): Promise<{ events: AgentEvent[]; result: TurnResult }> {
  const agent = new LoopAgent({
    name: 'helper',
    provider,
    model: 'claude-sonnet-5-5',
    instructions: 'Be brief.',
    tools: [weather],
  })
  const events: AgentEvent[] = []
  let result: TurnResult | null = null
  for await (const event of agent.run({
    turnId: 't1',
    history: [{ role: 'user', content: [{ type: 'text', text: 'Weather in Oslo?' }] }],
  })) {
    events.push(event)
    if (event.type === 'done') result = event.result
  }
  if (result === null) throw new Error('no result')
  return { events, result }
}

describe('record and replay', () => {
  it('runs a recorded turn again with the same events and the same result', async () => {
    const live = new FakeProvider([
      [
        { type: 'text-delta', text: 'Let me look.' },
        { type: 'tool-call', id: 'c1', name: 'weather', arguments: { city: 'Oslo' } },
        { type: 'usage', inputTokens: 300, outputTokens: 20, cacheWriteTokens: 250 },
        { type: 'finish', reason: 'tool-use' },
      ],
      FakeProvider.text('It is sunny in Oslo.', {
        usage: { inputTokens: 340, outputTokens: 9 },
      }),
    ])
    const recorder = new SessionRecorder({
      name: 'oslo',
      clock: () => new Date('2026-12-04T10:00:00.000Z'),
    })
    const recorded = await turn(recorder.provider(live))
    const text = stringifyRecording(recorder.recording())

    const replay = new ReplayProvider(parseRecording(text), { match: 'request' })
    const replayed = await turn(replay)
    expect(replayed.events).toEqual(recorded.events)
    expect(replayed.result).toEqual(recorded.result)
    expect(replayed.result.costUsd).toBeGreaterThan(0)
    expect(replay.remaining).toBe(0)
    expect(replay.requests).toEqual(live.requests)
  })
})
