import { describe, expect, it } from 'vitest'
import type { ProviderMessage } from '@foreman-ts/protocol'
import { FakeProvider } from '@foreman-ts/test-support'
import type {
  AgentEvent,
  Provider,
  SpanAttributes,
  SpanOptions,
  TraceSpan,
  TurnTracer,
} from '../src/index.ts'
import { GEN_AI, runTurn } from '../src/index.ts'

const user = (text: string): ProviderMessage => ({
  role: 'user',
  content: [{ type: 'text', text }],
})

interface Recorded {
  name: string
  kind: SpanOptions['kind']
  attributes: Record<string, unknown>
  error: string | null
  ended: boolean
}

/** A tracer that keeps each span in a list. */
function memoryTracer(): TurnTracer & { spans: Recorded[] } {
  const spans: Recorded[] = []
  return {
    spans,
    startSpan(name: string, options: SpanOptions): TraceSpan {
      const span: Recorded = {
        name,
        kind: options.kind,
        attributes: { ...options.attributes },
        error: null,
        ended: false,
      }
      spans.push(span)
      return {
        setAttributes(attributes: SpanAttributes) {
          Object.assign(span.attributes, attributes)
        },
        fail(message: string) {
          span.error = message
        },
        end() {
          span.ended = true
        },
      }
    },
  }
}

async function run(events: AsyncIterable<AgentEvent>): Promise<AgentEvent[]> {
  const all: AgentEvent[] = []
  for await (const event of events) all.push(event)
  return all
}

describe('the spans of the turn runner', () => {
  it('makes a chat span for each request and an execute_tool span for each tool run', async () => {
    const provider = new FakeProvider([
      [
        { type: 'tool-call', id: 'c1', name: 'echo', arguments: { text: 'a' } },
        { type: 'usage', inputTokens: 100, outputTokens: 10, cacheReadTokens: 40 },
        { type: 'finish', reason: 'tool-use' },
      ],
      FakeProvider.text('Done.', { usage: { inputTokens: 200, outputTokens: 20 } }),
    ])
    const tracer = memoryTracer()
    await run(
      runTurn(
        {
          name: 'helper',
          provider,
          model: 'test-model',
          maxTokens: 512,
          temperature: 0.5,
          price: { input: 1, output: 10, cacheRead: 0.1 },
          tools: [
            {
              name: 'echo',
              description: 'Gives back the text.',
              inputSchema: { type: 'object' },
              run: args => String(args.text),
            },
          ],
        },
        { turnId: 't1', history: [user('x')] },
        { tracer },
      ),
    )
    expect(tracer.spans.map(span => [span.name, span.kind])).toEqual([
      ['chat test-model', 'client'],
      ['execute_tool echo', 'internal'],
      ['chat test-model', 'client'],
    ])
    expect(tracer.spans.every(span => span.ended)).toBe(true)
    const [chat, tool] = tracer.spans
    expect(chat?.attributes).toEqual({
      [GEN_AI.operationName]: 'chat',
      [GEN_AI.providerName]: 'fake',
      [GEN_AI.requestModel]: 'test-model',
      [GEN_AI.requestMaxTokens]: 512,
      [GEN_AI.requestTemperature]: 0.5,
      [GEN_AI.agentName]: 'helper',
      [GEN_AI.usageInputTokens]: 100,
      [GEN_AI.usageOutputTokens]: 10,
      [GEN_AI.usageCacheReadTokens]: 40,
      [GEN_AI.usageCacheCreationTokens]: 0,
      [GEN_AI.costUsd]: (60 * 1 + 40 * 0.1 + 10 * 10) / 1e6,
      [GEN_AI.responseFinishReasons]: ['tool-use'],
    })
    expect(tool?.attributes).toEqual({
      [GEN_AI.operationName]: 'execute_tool',
      [GEN_AI.toolName]: 'echo',
      [GEN_AI.toolCallId]: 'c1',
      [GEN_AI.toolType]: 'function',
    })
    expect(tool?.error).toBeNull()
  })

  it('marks the span of a failed request and of a failed tool', async () => {
    const provider = new FakeProvider([
      FakeProvider.toolCall('boom', {}),
      FakeProvider.error('The model is down.'),
    ])
    const tracer = memoryTracer()
    await run(
      runTurn(
        {
          name: 'a',
          provider,
          model: 'm',
          tools: [
            {
              name: 'boom',
              description: 'Fails.',
              inputSchema: { type: 'object' },
              run: () => {
                throw new Error('No disk.')
              },
            },
          ],
        },
        { turnId: 't1', history: [user('x')] },
        { tracer },
      ),
    )
    expect(tracer.spans.map(span => [span.name, span.error])).toEqual([
      ['chat m', null],
      ['execute_tool boom', 'No disk.'],
      ['chat m', 'The model is down.'],
    ])
    expect(tracer.spans.every(span => span.ended)).toBe(true)
  })

  it('ends the open span when the turn stops', async () => {
    const controller = new AbortController()
    const provider = new FakeProvider([
      () => {
        controller.abort()
        return FakeProvider.text('never')
      },
    ])
    const tracer = memoryTracer()
    await run(
      runTurn(
        { name: 'a', provider, model: 'm' },
        { turnId: 't1', history: [user('x')] },
        { tracer, signal: controller.signal },
      ),
    )
    expect(tracer.spans).toHaveLength(1)
    expect(tracer.spans[0]?.ended).toBe(true)
    expect(tracer.spans[0]?.error).toBe('The operation was aborted')
  })
})

describe('the active span of the turn runner (ADR 0198)', () => {
  /** A tracer whose spans have `run`: the name of the span is in `active` while the work runs. */
  function activeTracer(): TurnTracer & { active: string[] } {
    const active: string[] = []
    return {
      active,
      startSpan(name: string): TraceSpan {
        return {
          setAttributes() {},
          fail() {},
          end() {},
          run<T>(work: () => T): T {
            active.push(name)
            try {
              return work()
            } finally {
              active.pop()
            }
          },
        }
      },
    }
  }

  it('calls the provider and the tool while their span is the active span', async () => {
    const fake = new FakeProvider([
      FakeProvider.toolCall('echo', { text: 'a' }),
      FakeProvider.text('Done.'),
    ])
    const tracer = activeTracer()
    const seen: (string | undefined)[] = []
    const provider: Provider = {
      name: 'probe',
      stream(request, options) {
        seen.push(tracer.active.at(-1))
        const chunks = fake.stream(request, options)[Symbol.asyncIterator]()
        return {
          [Symbol.asyncIterator]: () => ({
            next() {
              seen.push(tracer.active.at(-1))
              return chunks.next()
            },
          }),
        }
      },
    }
    const events = await run(
      runTurn(
        {
          name: 'helper',
          provider,
          model: 'test-model',
          tools: [
            {
              name: 'echo',
              description: 'Gives back the text.',
              inputSchema: { type: 'object' },
              run: args => {
                seen.push(tracer.active.at(-1))
                return String(args.text)
              },
            },
          ],
        },
        { turnId: 't1', history: [user('x')] },
        { tracer },
      ),
    )
    expect(events.at(-1)).toMatchObject({ type: 'done' })
    expect(new Set(seen)).toEqual(new Set(['chat test-model', 'execute_tool echo']))
    expect(tracer.active).toEqual([])
  })

  it('stops the stream of the provider when the consumer stops', async () => {
    let returned = false
    const provider: Provider = {
      name: 'probe',
      stream: () => ({
        [Symbol.asyncIterator]: () => ({
          next: () => Promise.resolve({ done: false, value: { type: 'text-delta', text: 'a' } }),
          return() {
            returned = true
            return Promise.resolve({ done: true, value: undefined })
          },
        }),
      }),
    }
    for await (const event of runTurn(
      { name: 'helper', provider, model: 'test-model' },
      { turnId: 't1', history: [user('x')] },
      { tracer: activeTracer() },
    ))
      if (event.type === 'text-delta') break
    expect(returned).toBe(true)
  })
})
