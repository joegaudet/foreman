import { afterEach, describe, expect, it } from 'vitest'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import type { ReadableSpan } from '@opentelemetry/sdk-trace'
import { LoopAgent } from '@foreman-ts/core'
import type { Provider } from '@foreman-ts/core'
import { FakeProvider } from '@foreman-ts/test-support'
import { agentTurn, fakeRunner, idOf, send, testServer } from './helpers.ts'
import { activeSpanId, registerPropagation, resetPropagation } from './otel.ts'

// The trace context of a request and of its agent turn (ADR 0198).

const TRACE_ID = '0af7651916cd43dd8448eb211c80319c'
const BROWSER_SPAN_ID = 'b7ad6b7169203331'
const TRACEPARENT = `00-${TRACE_ID}-${BROWSER_SPAN_ID}-01`

function tracing() {
  const exporter = new InMemorySpanExporter()
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })
  return { exporter, tracer: provider.getTracer('test') }
}

const named = (spans: ReadableSpan[], name: string) => {
  const span = spans.find(candidate => candidate.name === name)
  if (span === undefined)
    throw new Error(`no span ${name} in ${spans.map(candidate => candidate.name).join(', ')}`)
  return span
}

/** A provider that keeps the id of the active span at each call and each step of its stream. */
function probeProvider(fake: FakeProvider) {
  const seen: (string | undefined)[] = []
  const provider: Provider = {
    name: 'probe',
    stream(request, options) {
      seen.push(activeSpanId())
      const chunks = fake.stream(request, options)[Symbol.asyncIterator]()
      return {
        [Symbol.asyncIterator]: () => ({
          next() {
            seen.push(activeSpanId())
            return chunks.next()
          },
        }),
      }
    },
  }
  return { provider, seen }
}

afterEach(() => {
  resetPropagation()
})

describe('the trace context of a request', () => {
  it('makes the server span a child of the span in the traceparent header', async () => {
    registerPropagation()
    const { exporter, tracer } = tracing()
    const server = testServer({ tracer })
    await send(server, 'GET', '/foreman/tools', { headers: { traceparent: TRACEPARENT } })
    const span = named(exporter.getFinishedSpans(), 'GET /foreman/tools')
    expect(span.spanContext().traceId).toBe(TRACE_ID)
    expect(span.parentSpanContext?.spanId).toBe(BROWSER_SPAN_ID)
    expect(span.parentSpanContext?.isRemote).toBe(true)
  })

  it('starts a new trace for a request with no traceparent header or a bad one', async () => {
    registerPropagation()
    const { exporter, tracer } = tracing()
    const server = testServer({ tracer })
    await send(server, 'GET', '/foreman/tools')
    await send(server, 'GET', '/foreman/tools', { headers: { traceparent: 'not-a-trace' } })
    const spans = exporter.getFinishedSpans()
    expect(spans).toHaveLength(2)
    for (const span of spans) expect(span.parentSpanContext).toBeUndefined()
  })

  it('does not read the header when the host has no propagator', async () => {
    const { exporter, tracer } = tracing()
    const server = testServer({ tracer })
    const sent = await send(server, 'GET', '/foreman/tools', {
      headers: { traceparent: TRACEPARENT },
    })
    expect(sent.status).toBe(200)
    const span = named(exporter.getFinishedSpans(), 'GET /foreman/tools')
    expect(span.parentSpanContext).toBeUndefined()
    expect(span.spanContext().traceId).not.toBe(TRACE_ID)
  })

  it('keeps the span of the host as the parent when the host has an active span', async () => {
    registerPropagation({ manager: true })
    const { exporter, tracer } = tracing()
    const server = testServer({ tracer })
    await tracer.startActiveSpan('host request', async host => {
      await send(server, 'GET', '/foreman/tools', { headers: { traceparent: TRACEPARENT } })
      host.end()
    })
    const spans = exporter.getFinishedSpans()
    const span = named(spans, 'GET /foreman/tools')
    expect(span.parentSpanContext?.spanId).toBe(named(spans, 'host request').spanContext().spanId)
  })

  it('makes the server span the active span while the request runs', async () => {
    registerPropagation({ manager: true })
    const { exporter, tracer } = tracing()
    let active: string | undefined
    const server = testServer({
      tracer,
      authenticate: () => {
        active = activeSpanId()
        return { id: 'alice' }
      },
    })
    await send(server, 'GET', '/foreman/tools')
    const span = named(exporter.getFinishedSpans(), 'GET /foreman/tools')
    expect(active).toBe(span.spanContext().spanId)
  })

  it('answers with no tracer provider, no propagator and a traceparent header', async () => {
    const server = testServer({ runTurn: async () => {} })
    const sent = await send(server, 'GET', '/foreman/tools', {
      headers: { traceparent: TRACEPARENT },
    })
    expect(sent.status).toBe(200)
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect(await send(server, 'GET', `/foreman/turns/${turn}`)).toMatchObject({
      body: { data: { attributes: { state: 'done' } } },
    })
  })
})

describe('the trace context of an agent turn', () => {
  /** Starts an agent turn with the traceparent header. Gives the id of the turn. */
  async function tracedTurn(server: ReturnType<typeof testServer>, agents: string[]) {
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const sent = await send(server, 'POST', '/foreman/turns', {
      headers: { traceparent: TRACEPARENT },
      body: {
        data: {
          type: 'turn',
          attributes: { author: 'agent', authorId: agents[0] },
          relationships: {
            session: { data: { type: 'session', id: session } },
            agents: { data: agents.map(id => ({ type: 'agent', id })) },
          },
        },
      },
    })
    expect(sent.status).toBe(201)
    return idOf(sent)
  }

  const agent = async (server: ReturnType<typeof testServer>, name: string) =>
    idOf(
      await send(server, 'POST', '/foreman/agents', {
        body: { data: { type: 'agent', attributes: { name, kind: 'loop' } } },
      }),
    )

  it('makes the invoke_agent span a child of the span of the request, in the trace of the browser', async () => {
    registerPropagation()
    const { exporter, tracer } = tracing()
    const server = testServer({
      tracer,
      runTurn: fakeRunner(new FakeProvider([FakeProvider.text('Hi')])),
    })
    const turn = await tracedTurn(server, [await agent(server, 'Helper')])
    await server.runtime.settled(turn)
    const spans = exporter.getFinishedSpans()
    const request = named(spans, 'POST /foreman/turns')
    const invoke = named(spans, 'invoke_agent Helper')
    expect(request.parentSpanContext?.spanId).toBe(BROWSER_SPAN_ID)
    expect(invoke.parentSpanContext?.spanId).toBe(request.spanContext().spanId)
    expect(invoke.spanContext().traceId).toBe(TRACE_ID)
    expect(invoke.links).toEqual([])
  })

  for (const manager of [false, true])
    it(`makes the turn of the next agent a new trace with a link to the request (context manager: ${String(manager)})`, async () => {
      registerPropagation({ manager })
      const { exporter, tracer } = tracing()
      const provider = new FakeProvider([FakeProvider.text('One'), FakeProvider.text('Two')])
      const server = testServer({ tracer, runTurn: fakeRunner(provider) })
      const turn = await tracedTurn(server, [
        await agent(server, 'First'),
        await agent(server, 'Second'),
      ])
      await server.runtime.settled(turn)
      const spans = exporter.getFinishedSpans()
      const request = named(spans, 'POST /foreman/turns')
      const first = named(spans, 'invoke_agent First')
      const second = named(spans, 'invoke_agent Second')
      expect(first.parentSpanContext?.spanId).toBe(request.spanContext().spanId)
      expect(second.parentSpanContext).toBeUndefined()
      expect(second.spanContext().traceId).not.toBe(TRACE_ID)
      expect(second.links.map(link => link.context.spanId)).toEqual([request.spanContext().spanId])
      expect(second.links[0]?.context.traceId).toBe(TRACE_ID)
    })

  it('keeps a link of the host on each turn when the host gives only a link', async () => {
    const { exporter, tracer } = tracing()
    const server = testServer({ tracer, runTurn: async () => {} })
    const origin = tracer.startSpan('host job')
    origin.end()
    const { session, agent: helper, turn: before } = await agentTurn(server)
    await server.runtime.settled(before)
    const turn = await server.registry.resources.insert('turn', {
      attributes: { author: 'agent', authorId: helper },
      relationships: { session: { data: { type: 'session', id: session } } },
    })
    await server.runtime.startAgentTurn(turn, session, null, { link: origin.spanContext() })
    await server.runtime.settled(turn.id)
    const invoke = exporter
      .getFinishedSpans()
      .filter(span => span.name === 'invoke_agent Helper')
      .at(-1)
    expect(invoke?.links.map(link => link.context.spanId)).toEqual([origin.spanContext().spanId])
    expect(invoke?.parentSpanContext).toBeUndefined()
  })
})

describe('the active span of a turn', () => {
  it('runs the provider in the chat span and the tool in the execute_tool span', async () => {
    registerPropagation({ manager: true })
    const { exporter, tracer } = tracing()
    const { provider, seen } = probeProvider(
      new FakeProvider([FakeProvider.toolCall('add', { a: 1, b: 2 }), FakeProvider.text('3')]),
    )
    let inTool: string | undefined
    const server = testServer({
      tracer,
      tools: {
        add: ({ a, b }) => {
          inTool = activeSpanId()
          return Number(a) + Number(b)
        },
      },
      agents: (record, { tools }) =>
        new LoopAgent({ name: record.attributes.name, provider, model: 'test-model', tools }),
    })
    const { turn } = await agentTurn(server, {
      tools: [{ name: 'add', execution: 'server', approval: 'auto' }],
    })
    await server.runtime.settled(turn)
    const spans = exporter.getFinishedSpans()
    const chats = spans.filter(span => span.name === 'chat test-model')
    expect(chats).toHaveLength(2)
    expect(new Set(seen)).toEqual(new Set(chats.map(span => span.spanContext().spanId)))
    // The runtime runs the tool, in its own execute_tool span, below the one of the runner.
    const tool = spans.filter(span => span.name === 'execute_tool add')
    expect(tool.map(span => span.spanContext().spanId)).toContain(inTool)
    for (const span of [...chats, ...tool])
      expect(span.spanContext().traceId).toBe(
        named(spans, 'invoke_agent Helper').spanContext().traceId,
      )
  })

  it('runs a tool of the runTurn seam in its execute_tool span, and the run in invoke_agent', async () => {
    registerPropagation({ manager: true })
    const { exporter, tracer } = tracing()
    const provider = new FakeProvider([
      FakeProvider.toolCall('add', { a: 1, b: 2 }),
      FakeProvider.text('3'),
    ])
    let inTool: string | undefined
    let inRun: string | undefined
    const runner = fakeRunner(provider)
    const server = testServer({
      tracer,
      tools: {
        add: ({ a, b }) => {
          inTool = activeSpanId()
          return Number(a) + Number(b)
        },
      },
      runTurn: async run => {
        inRun = activeSpanId()
        await runner(run)
      },
    })
    const { turn } = await agentTurn(server, {
      tools: [{ name: 'add', execution: 'server', approval: 'auto' }],
    })
    await server.runtime.settled(turn)
    const spans = exporter.getFinishedSpans()
    expect(inTool).toBe(named(spans, 'execute_tool add').spanContext().spanId)
    expect(inRun).toBe(named(spans, 'invoke_agent Helper').spanContext().spanId)
  })

  it('runs a turn with no context manager as before', async () => {
    const { exporter, tracer } = tracing()
    const { provider, seen } = probeProvider(new FakeProvider([FakeProvider.text('Hi')]))
    const server = testServer({
      tracer,
      agents: record =>
        new LoopAgent({ name: record.attributes.name, provider, model: 'test-model' }),
    })
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect(new Set(seen)).toEqual(new Set([undefined]))
    const spans = exporter.getFinishedSpans()
    expect(named(spans, 'chat test-model').parentSpanContext?.spanId).toBe(
      named(spans, 'invoke_agent Helper').spanContext().spanId,
    )
  })
})
