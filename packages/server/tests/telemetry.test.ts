import { describe, expect, it } from 'vitest'
import { SpanKind, SpanStatusCode } from '@opentelemetry/api'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import type { ReadableSpan } from '@opentelemetry/sdk-trace'
import { LoopAgent } from '@foreman-ts/core'
import { FakeProvider } from '@foreman-ts/test-support'
import { agentTurn, fakeRunner, send, testServer } from './helpers.ts'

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

describe('the OpenTelemetry spans of the server', () => {
  it('makes an invoke_agent span with chat and execute_tool spans in it', async () => {
    const { exporter, tracer } = tracing()
    const provider = new FakeProvider([
      [
        { type: 'tool-call', id: 'c1', name: 'add', arguments: { a: 1, b: 2 } },
        { type: 'usage', inputTokens: 100, outputTokens: 10 },
        { type: 'finish', reason: 'tool-use' },
      ],
      FakeProvider.text('3', { usage: { inputTokens: 200, outputTokens: 5 } }),
    ])
    const server = testServer({
      tracer,
      tools: { add: ({ a, b }) => Number(a) + Number(b) },
      agents: (agent, { tools }) =>
        new LoopAgent({
          name: agent.attributes.name,
          provider,
          model: 'test-model',
          tools,
          price: { input: 1, output: 10 },
        }),
    })
    const { session, turn, agent } = await agentTurn(server, {
      tools: [{ name: 'add', execution: 'server', approval: 'auto' }],
    })
    await server.runtime.settled(turn)
    const spans = exporter.getFinishedSpans()
    const invoke = named(spans, 'invoke_agent Helper')
    expect(invoke.kind).toBe(SpanKind.INTERNAL)
    expect(invoke.attributes).toMatchObject({
      'gen_ai.operation.name': 'invoke_agent',
      'gen_ai.agent.name': 'Helper',
      'gen_ai.agent.id': agent,
      'gen_ai.conversation.id': session,
      'foreman.turn.id': turn,
      'foreman.turn.state': 'done',
      'gen_ai.usage.input_tokens': 300,
      'gen_ai.usage.output_tokens': 15,
      'foreman.cost_usd': (300 + 150) / 1e6,
    })
    const chats = spans.filter(span => span.name === 'chat test-model')
    expect(chats).toHaveLength(2)
    expect(chats[0]?.kind).toBe(SpanKind.CLIENT)
    expect(chats[0]?.attributes).toMatchObject({
      'gen_ai.operation.name': 'chat',
      'gen_ai.provider.name': 'fake',
      'gen_ai.request.model': 'test-model',
      'gen_ai.conversation.id': session,
      'gen_ai.usage.input_tokens': 100,
      'gen_ai.usage.output_tokens': 10,
      'foreman.cost_usd': 200 / 1e6,
    })
    const tool = named(spans, 'execute_tool add')
    expect(tool.attributes).toMatchObject({
      'gen_ai.tool.name': 'add',
      'gen_ai.tool.call.id': 'c1',
      'gen_ai.conversation.id': session,
    })
    for (const child of [...chats, tool]) {
      expect(child.parentSpanContext?.spanId).toBe(invoke.spanContext().spanId)
      expect(child.spanContext().traceId).toBe(invoke.spanContext().traceId)
    }
  })

  it('marks the invoke_agent span of a failed turn', async () => {
    const { exporter, tracer } = tracing()
    const server = testServer({
      tracer,
      runTurn: async () => {
        throw new Error('The model is down.')
      },
    })
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    const invoke = named(exporter.getFinishedSpans(), 'invoke_agent Helper')
    expect(invoke.status).toEqual({ code: SpanStatusCode.ERROR, message: 'The model is down.' })
    expect(invoke.attributes['foreman.turn.state']).toBe('error')
  })

  it('makes an execute_tool span for a tool of the runTurn seam', async () => {
    const { exporter, tracer } = tracing()
    const provider = new FakeProvider([
      FakeProvider.toolCall('add', { a: 1, b: 2 }),
      FakeProvider.text('3'),
    ])
    const server = testServer({
      tracer,
      tools: { add: ({ a, b }) => Number(a) + Number(b) },
      runTurn: fakeRunner(provider),
    })
    const { turn } = await agentTurn(server, {
      tools: [{ name: 'add', execution: 'server', approval: 'auto' }],
    })
    await server.runtime.settled(turn)
    const spans = exporter.getFinishedSpans()
    const tool = named(spans, 'execute_tool add')
    expect(tool.attributes).toMatchObject({
      'gen_ai.operation.name': 'execute_tool',
      'gen_ai.tool.name': 'add',
      'foreman.tool.execution': 'server',
    })
    expect(tool.parentSpanContext?.spanId).toBe(
      named(spans, 'invoke_agent Helper').spanContext().spanId,
    )
  })

  it('makes a server span for each HTTP request', async () => {
    const { exporter, tracer } = tracing()
    const server = testServer({ tracer })
    await send(server, 'GET', '/foreman/sessions/nope')
    await send(server, 'GET', '/foreman/tools', { token: null })
    const spans = exporter.getFinishedSpans()
    const show = named(spans, 'GET /foreman/sessions/{id}')
    expect(show.kind).toBe(SpanKind.SERVER)
    expect(show.attributes).toMatchObject({
      'http.request.method': 'GET',
      'http.route': '/foreman/sessions/{id}',
      'url.path': '/foreman/sessions/nope',
      'http.response.status_code': 404,
      'foreman.resource.type': 'session',
    })
    expect(named(spans, 'GET /foreman/tools').attributes['http.response.status_code']).toBe(401)
  })
})
