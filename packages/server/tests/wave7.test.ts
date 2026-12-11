// The wave 7 behavior of the server that the conformance cases do not check: the session
// totals with usage, the budget use, the attachment limits, the stop of a multi-agent turn and
// the span link of a turn.
import { describe, expect, it } from 'vitest'
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import { FakeProvider } from '@foreman-ts/test-support'
import { agentTurn, fakeRunner, idOf, send, testServer } from './helpers.ts'
import type { TestServer } from './helpers.ts'

async function attributes(server: TestServer, path: string) {
  const sent = await send(server, 'GET', path)
  return (sent.body as { data: { attributes: Record<string, unknown> } }).data.attributes
}

const turnBody = (session: string, agent: string, extra: Record<string, unknown> = {}) => ({
  data: {
    type: 'turn',
    attributes: { author: 'agent', authorId: agent },
    relationships: { session: { data: { type: 'session', id: session } } },
    ...extra,
  },
})

describe('the session totals', () => {
  it('add the usage and the cost of each turn to the session', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('One', { usage: { inputTokens: 10, outputTokens: 2 } }),
      FakeProvider.text('Two', { usage: { inputTokens: 5, outputTokens: 1 } }),
    ])
    const server = testServer({ runTurn: fakeRunner(provider) })
    const { session, agent, turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    const second = idOf(
      await send(server, 'POST', '/foreman/turns', { body: turnBody(session, agent) }),
    )
    await server.runtime.settled(second)
    expect(await attributes(server, `/foreman/sessions/${session}`)).toMatchObject({
      usage: { inputTokens: 15, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 },
      costUsd: 0.02,
    })
  })
})

describe('the budget of a session', () => {
  it('counts each model request, and refuses the next turn when it is spent', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('One', { usage: { inputTokens: 10, outputTokens: 2 } }),
    ])
    const server = testServer({ runTurn: fakeRunner(provider) })
    const budget = idOf(
      await send(server, 'POST', '/foreman/budgets', {
        body: { data: { type: 'budget', attributes: { scope: 'session', maxSteps: 1 } } },
      }),
    )
    const agent = idOf(
      await send(server, 'POST', '/foreman/agents', {
        body: { data: { type: 'agent', attributes: { name: 'Helper', kind: 'loop' } } },
      }),
    )
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: {
          data: {
            type: 'session',
            attributes: { mode: 'strict' },
            relationships: { budget: { data: { type: 'budget', id: budget } } },
          },
        },
      }),
    )
    const first = idOf(
      await send(server, 'POST', '/foreman/turns', { body: turnBody(session, agent) }),
    )
    await server.runtime.settled(first)
    expect(await attributes(server, `/foreman/budgets/${budget}`)).toMatchObject({
      used: { inputTokens: 10, outputTokens: 2, costUsd: 0.01, steps: 1 },
    })
    const refused = await send(server, 'POST', '/foreman/turns', { body: turnBody(session, agent) })
    expect(refused.status).toBe(429)
    expect(refused.headers.get('retry-after')).toBeNull()
    expect(await send(server, 'GET', `/foreman/turns?filter[session]=${session}`)).toMatchObject({
      body: { data: [{ id: first }] },
    })
  })
})

describe('a turn', () => {
  it('in a session that does not exist gets 422 at the session relationship', async () => {
    const server = testServer()
    const sent = await send(server, 'POST', '/foreman/turns', {
      body: {
        data: {
          type: 'turn',
          attributes: { author: 'user', authorId: 'alice' },
          relationships: { session: { data: { type: 'session', id: 'nope' } } },
        },
      },
    })
    expect(sent.status).toBe(422)
    expect(sent.body).toMatchObject({
      errors: [{ source: { pointer: '/data/relationships/session' } }],
    })
  })
})

describe('the attachments', () => {
  async function attachment(server: TestServer) {
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const id = idOf(
      await send(server, 'POST', '/foreman/attachments', {
        body: {
          data: {
            type: 'attachment',
            attributes: { name: 'a.bin', mediaType: 'application/octet-stream' },
            relationships: { session: { data: { type: 'session', id: session } } },
          },
        },
      }),
    )
    return { session, id }
  }

  const upload = (server: TestServer, id: string, body: string) =>
    send(server, 'POST', `/foreman/attachments/${id}/content`, {
      body,
      headers: { 'content-type': 'application/octet-stream' },
    })

  it('refuses a file above the limit with 422, and a second upload with 409', async () => {
    const server = testServer({ maxAttachmentBytes: 3 })
    const { id } = await attachment(server)
    expect((await upload(server, id, 'abcd')).status).toBe(422)
    expect((await upload(server, id, 'abc')).status).toBe(200)
    expect((await upload(server, id, 'abc')).status).toBe(409)
  })

  it('refuses a streamed file above the limit that has no Content-Length', async () => {
    const server = testServer({ maxAttachmentBytes: 3 })
    const { id } = await attachment(server)
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('ab'))
        controller.enqueue(new TextEncoder().encode('cd'))
        controller.close()
      },
    })
    // Node needs `duplex: 'half'` for a stream body. The DOM `RequestInit` type has no field for it.
    const init: RequestInit & { duplex: 'half' } = {
      method: 'POST',
      headers: {
        authorization: 'Bearer alice',
        'content-type': 'application/octet-stream',
        'foreman-version': '1',
      },
      body,
      duplex: 'half',
    }
    const response = await server.fetch(
      new Request(`http://foreman.test/foreman/attachments/${id}/content`, init),
    )
    expect(response.headers.get('content-length')).toBeNull()
    expect(response.status).toBe(422)
    expect(await attributes(server, `/foreman/attachments/${id}`)).toMatchObject({ size: null })
  })

  it('deletes the content with the session', async () => {
    const server = testServer()
    const { session, id } = await attachment(server)
    expect((await upload(server, id, 'abc')).status).toBe(200)
    expect((await send(server, 'DELETE', `/foreman/sessions/${session}`)).status).toBe(204)
    expect((await send(server, 'GET', `/foreman/attachments/${id}/content`)).status).toBe(404)
  })
})

describe('a multi-agent turn', () => {
  it('runs no next agent after a stop', async () => {
    const server = testServer({
      runTurn: run =>
        new Promise<void>(resolve => {
          run.signal.addEventListener('abort', () => resolve())
        }),
    })
    const agents: string[] = []
    for (const name of ['first', 'second'])
      agents.push(
        idOf(
          await send(server, 'POST', '/foreman/agents', {
            body: { data: { type: 'agent', attributes: { name, kind: 'loop' } } },
          }),
        ),
      )
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const turn = idOf(
      await send(server, 'POST', '/foreman/turns', {
        body: turnBody(session, agents[0] ?? '', {
          relationships: {
            session: { data: { type: 'session', id: session } },
            agents: { data: agents.map(id => ({ type: 'agent', id })) },
          },
        }),
      }),
    )
    const stopped = await send(server, 'POST', `/foreman/turns/${turn}/stop`)
    expect(stopped.status).toBe(200)
    await server.runtime.settled(turn)
    const turns = await send(server, 'GET', `/foreman/turns?filter[session]=${session}`)
    expect((turns.body as { data: unknown[] }).data).toHaveLength(1)
    expect(await attributes(server, `/foreman/sessions/${session}`)).toMatchObject({
      state: 'idle',
    })
  })

  it('refuses a multi-agent turn whose authorId is not the first agent', async () => {
    const server = testServer()
    const { agent } = await agentTurn(server, {})
    const other = idOf(
      await send(server, 'POST', '/foreman/agents', {
        body: { data: { type: 'agent', attributes: { name: 'Other', kind: 'loop' } } },
      }),
    )
    const fresh = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const sent = await send(server, 'POST', '/foreman/turns', {
      body: turnBody(fresh, agent, {
        relationships: {
          session: { data: { type: 'session', id: fresh } },
          agents: {
            data: [
              { type: 'agent', id: other },
              { type: 'agent', id: agent },
            ],
          },
        },
      }),
    })
    expect(sent.status).toBe(422)
  })
})

describe('the span of an agent turn', () => {
  it('makes the invoke_agent span a child of the span of the POST /foreman/turns request', async () => {
    const exporter = new InMemorySpanExporter()
    const tracer = new TracerProvider({
      spanProcessors: [new SimpleSpanProcessor({ exporter })],
    }).getTracer('test')
    const server = testServer({ tracer, runTurn: async () => {} })
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    const spans = exporter.getFinishedSpans()
    const request = spans.find(span => span.name === 'POST /foreman/turns')
    const invoke = spans.find(span => span.name === 'invoke_agent Helper')
    // The request starts the turn, so it is the parent, with no link (ADR 0198).
    expect(invoke?.parentSpanContext?.spanId).toBe(request?.spanContext().spanId)
    expect(invoke?.spanContext().traceId).toBe(request?.spanContext().traceId)
    expect(invoke?.links).toEqual([])
  })
})
