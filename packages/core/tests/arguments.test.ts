import { describe, expect, it } from 'vitest'
import type { ProviderMessage } from '@foreman-ts/protocol'
import { FakeProvider } from '@foreman-ts/test-support'
import type { AgentEvent, Tool, ToolContext } from '../src/index.ts'
import { ToolRouter, runAgentTurn, runTurn } from '../src/index.ts'

const context: ToolContext = {
  toolCallId: 'c1',
  turnId: 't1',
  signal: new AbortController().signal,
}

let runs = 0
const weather: Tool = {
  name: 'weather',
  description: 'Gives the weather of a city.',
  inputSchema: {
    type: 'object',
    properties: { city: { type: 'string', minLength: 1 }, days: { type: 'integer' } },
    required: ['city'],
    additionalProperties: false,
  },
  approval: 'ask',
  run: args => {
    runs += 1
    return `Cold in ${String(args.city)}`
  },
}

const user = (text: string): ProviderMessage => ({
  role: 'user',
  content: [{ type: 'text', text }],
})

async function collect(events: AsyncIterable<AgentEvent>): Promise<AgentEvent[]> {
  const all: AgentEvent[] = []
  for await (const event of events) all.push(event)
  return all
}

const transitions = (events: AgentEvent[]) =>
  events.flatMap(event =>
    event.type === 'machine' && event.machine === 'tool-call' ? [`${event.event}`] : [],
  )

describe('the JSON Schema check of tool arguments', () => {
  it('gives null for valid arguments, and a clear error for each problem', () => {
    const router = new ToolRouter([weather])
    expect(router.check({ id: 'c1', name: 'weather', arguments: { city: 'Halifax' } })).toBe(null)
    expect(router.check({ id: 'c1', name: 'weather', arguments: { days: 'two' } })).toBe(
      'The arguments of the tool weather are not valid: the arguments must have the property "city"; /days must be integer. Correct the arguments and call the tool again.',
    )
    expect(
      router.check({ id: 'c1', name: 'weather', arguments: { city: 'Halifax', unit: 'C' } }),
    ).toBe(
      'The arguments of the tool weather are not valid: the arguments must not have the property "unit". Correct the arguments and call the tool again.',
    )
  })

  it('does not run a tool with bad arguments, and gives the error as the result', async () => {
    runs = 0
    const router = new ToolRouter([weather])
    const outcome = await router.run({ id: 'c1', name: 'weather', arguments: {} }, context)
    expect(outcome).toEqual({
      ok: false,
      error:
        'The arguments of the tool weather are not valid: the arguments must have the property "city". Correct the arguments and call the tool again.',
    })
    expect(runs).toBe(0)
  })

  it('runs a tool with a schema that does not compile, with no check', async () => {
    const odd: Tool = {
      ...weather,
      name: 'odd',
      approval: 'auto',
      inputSchema: { type: 'object', properties: { city: { $ref: '#/nowhere' } } },
    }
    const router = new ToolRouter([odd])
    expect(router.check({ id: 'c1', name: 'odd', arguments: { city: 1 } })).toBe(null)
    expect(await router.run({ id: 'c1', name: 'odd', arguments: { city: 'X' } }, context)).toEqual(
      expect.objectContaining({ ok: true, text: 'Cold in X' }),
    )
  })

  it('in the loop: fails the call before an approval, and the model gets the error', async () => {
    runs = 0
    const asked: string[] = []
    const provider = new FakeProvider([
      FakeProvider.toolCall('weather', { days: 2 }, 'call-1'),
      FakeProvider.text('I need a city.'),
    ])
    const events = await collect(
      runTurn(
        { name: 'helper', provider, model: 'test-model', tools: [weather] },
        { turnId: 't1', history: [user('Weather?')] },
        {
          approve: async request => {
            asked.push(request.name)
            return { approved: true }
          },
        },
      ),
    )
    expect(asked).toEqual([])
    expect(runs).toBe(0)
    expect(transitions(events)).toEqual(['run', 'fail'])
    const second = provider.requests[1].messages.at(-1)
    expect(second?.content).toEqual([
      {
        type: 'tool-result',
        id: 'call-1',
        result:
          'The arguments of the tool weather are not valid: the arguments must have the property "city". Correct the arguments and call the tool again.',
        isError: true,
      },
    ])
  })

  it('in an agent turn: a local call with bad arguments fails before an approval', async () => {
    runs = 0
    const asked: string[] = []
    const events = await collect(
      runAgentTurn(
        { turnId: 't1', history: [user('Weather?')] },
        {
          approve: async request => {
            asked.push(request.name)
            return { approved: true }
          },
        },
        { tools: [weather] },
        async function* (turn) {
          yield* turn.toolCall('call-1', 'weather', { city: '' }, { local: true })
          yield* turn.runTools()
        },
      ),
    )
    expect(asked).toEqual([])
    expect(runs).toBe(0)
    expect(transitions(events)).toEqual(['run', 'fail'])
    const result = events.find(event => event.type === 'tool-result')
    expect(result).toEqual({
      type: 'tool-result',
      toolCall: 'call-1',
      outcome: {
        ok: false,
        error:
          'The arguments of the tool weather are not valid: /city must NOT have fewer than 1 characters. Correct the arguments and call the tool again.',
      },
    })
  })
})

describe('the compiled schemas', () => {
  it('check the arguments in each new router, also for a schema with an $id', async () => {
    const tool: Tool = {
      ...weather,
      approval: 'auto',
      inputSchema: { ...weather.inputSchema, $id: 'https://example.com/weather.json' },
    }
    for (let turn = 0; turn < 3; turn++) {
      const router = new ToolRouter([tool])
      expect(router.check({ id: 'c1', name: 'weather', arguments: {} })).toMatch(/must have/)
    }
  })
})
