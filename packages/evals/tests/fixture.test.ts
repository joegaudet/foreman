import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ReplayProvider,
  maxCostUsd,
  parseRecording,
  runEvals,
  textContains,
  toolCalled,
} from '../src/index.ts'

const text = readFileSync(new URL('../recordings/weather.json', import.meta.url), 'utf8')

describe('the sample recording of version 1', () => {
  it('stays readable', () => {
    const recording = parseRecording(text)
    expect(recording.exchanges).toHaveLength(2)
    expect(recording.events.map(event => event.type)).toEqual(['machine', 'token.delta'])
  })

  it('runs as an eval with no network', async () => {
    const report = await runEvals({
      provider: new ReplayProvider(parseRecording(text)),
      model: 'claude-sonnet-5-5',
      config: {
        tools: [
          {
            name: 'weather',
            description: 'Gives the weather of a city.',
            inputSchema: { type: 'object' },
            run: args => `Sunny in ${String(args.city)}.`,
          },
        ],
      },
      cases: [
        {
          name: 'weather',
          input: 'Weather in Oslo?',
          checks: [
            textContains('sunny'),
            toolCalled('weather', { city: 'Oslo' }),
            maxCostUsd(0.01),
          ],
        },
      ],
    })
    expect(report.pass).toBe(true)
    expect(report.usage).toEqual({
      inputTokens: 640,
      outputTokens: 29,
      cacheReadTokens: 250,
      cacheWriteTokens: 250,
    })
  })
})
