import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@foreman-ts/protocol'
import { DovetailLink } from '../src/index.ts'
import { BASE_URL, TOKEN, fetchOf, testServer, until } from './helpers.ts'
import type { TestServer } from './helpers.ts'

async function session(server: TestServer) {
  const record = await server.resources.create('session', {
    data: { type: 'session', attributes: { mode: 'strict' } },
  })
  await server.runtime.opened(record)
  return record.id
}

describe('DovetailLink', () => {
  it('connects with the token, joins a session room and gets its events', async () => {
    const server = testServer({ runTurn: async run => run.text('Hi') })
    const id = await session(server)
    const link = await DovetailLink.connect({
      baseUrl: BASE_URL,
      token: TOKEN,
      fetch: fetchOf(server),
    })
    const events: SessionEvent[] = []
    link.onEvent(event => events.push(event))
    await link.join(`session:${id}`)
    server.bridge.emit(id, { type: 'error', code: 'test', message: 'A test event.' })
    await until(() => events.some(event => event.type === 'error'))
    expect(events.find(event => event.type === 'error')).toMatchObject({
      session: id,
      message: 'A test event.',
    })
    // The server sends `presence` when the user joins the room.
    expect(events.find(event => event.type === 'presence')).toMatchObject({
      members: [{ id: 'joe', kind: 'user' }],
    })
    link.close()
    server.close()
  })

  it('fails to connect with a token that the server refuses', async () => {
    const server = testServer()
    const error = await DovetailLink.connect({
      baseUrl: BASE_URL,
      token: 'wrong',
      fetch: fetchOf(server),
    }).catch((caught: unknown) => caught)
    expect(String(error)).toContain('unauthorized')
    server.close()
  })

  it('fails to connect when the first stream does not open', async () => {
    const error = await DovetailLink.connect({
      baseUrl: BASE_URL,
      token: TOKEN,
      backoff: { base: 1, max: 5 },
      fetch: async () => new Response('down', { status: 503 }),
    }).catch((caught: unknown) => caught)
    expect(String(error)).toContain(`${BASE_URL}/foreman/dovetail/sse`)
  })

  it('fails to join a room that the server refuses', async () => {
    const server = testServer()
    const link = await DovetailLink.connect({
      baseUrl: BASE_URL,
      token: TOKEN,
      fetch: fetchOf(server),
    })
    const error = await link.join('session:missing').catch((caught: unknown) => caught)
    expect(String(error)).toContain('forbidden')
    link.close()
    server.close()
  })

  it('sends a tool result as a write, and replays the feed of a room from a cursor', async () => {
    const server = testServer()
    const id = await session(server)
    const link = await DovetailLink.connect({
      baseUrl: BASE_URL,
      token: TOKEN,
      fetch: fetchOf(server),
    })
    const pending = server.bridge.requestClientTool(
      id,
      { toolCall: 'c1', turn: 't1', name: 'read_file', arguments: { path: 'a.txt' } },
      { timeoutMs: 2000 },
    )
    const events: SessionEvent[] = []
    link.onEvent(event => events.push(event))
    // The tool.call went out before the join; `since: c0` gets it again.
    await link.join(`session:${id}`, 'c0')
    await until(() => events.some(event => event.type === 'tool.call'))
    await link.sendToolResult(id, { toolCall: 'c1', ok: true, result: 'text' })
    expect(await pending).toEqual({ ok: true, result: 'text' })
    const refused = await link
      .sendToolResult(id, { toolCall: 'c1', ok: true, result: 'again' })
      .catch((caught: unknown) => caught)
    expect(String(refused)).toContain('409')
    link.close()
    server.close()
  })
})

/** A clock whose timers run only when the test runs them. */
function manualClock() {
  const timers = new Map<number, { run: () => void; ms: number }>()
  let next = 0
  return {
    timers,
    setTimeout(run: () => void, ms: number) {
      timers.set(++next, { run, ms })
      return next
    },
    clearTimeout(id: unknown) {
      if (typeof id === 'number') timers.delete(id)
    },
  }
}

describe('DovetailLink over the Dovetail client', () => {
  it('sends a ping every 30 s, so the server (60 s timeout) keeps the connection', async () => {
    const server = testServer()
    const bodies: string[] = []
    const base = fetchOf(server)
    const clock = manualClock()
    const link = await DovetailLink.connect({
      baseUrl: BASE_URL,
      token: TOKEN,
      clock,
      fetch: async (input, init) => {
        if (typeof init?.body === 'string') bodies.push(init.body)
        return base(input, init)
      },
    })
    const beat = [...clock.timers.entries()].find(([, timer]) => timer.ms === 30_000)
    expect(beat).toBeDefined()
    clock.timers.delete(beat![0])
    beat![1].run()
    await until(() => bodies.some(body => body.includes('"type":"ping"')))
    // After the pong, the next ping waits 30 s again.
    await until(() => [...clock.timers.values()].some(timer => timer.ms === 30_000))
    link.close()
    server.close()
  })

  it('connects again after the stream drops, and joins the room again from its cursor', async () => {
    const server = testServer()
    const id = await session(server)
    const base = fetchOf(server)
    const streams: ReadableStreamDefaultController<Uint8Array>[] = []
    let opens = 0
    const link = await DovetailLink.connect({
      baseUrl: BASE_URL,
      token: TOKEN,
      backoff: { base: 1, max: 5 },
      fetch: async (input, init) => {
        const response = await base(input, init)
        if (init?.method === 'POST' || response.body === null) return response
        opens++
        const reader = response.body.getReader()
        const body = new ReadableStream<Uint8Array>({
          start: controller => {
            streams.push(controller)
          },
          pull: async controller => {
            const { done, value } = await reader.read()
            if (done) controller.close()
            else controller.enqueue(value)
          },
          cancel: () => reader.cancel(),
        })
        return new Response(body, { status: response.status, headers: response.headers })
      },
    })
    const events: SessionEvent[] = []
    link.onEvent(event => events.push(event))
    let closed = false
    link.onClose(() => {
      closed = true
    })
    await link.join(`session:${id}`)
    streams[0]!.error(new Error('The network dropped.'))
    // The server sends an event while the link is down. The link joins the room again from its
    // last feed cursor, so the event comes after the reconnect.
    server.bridge.emit(id, { type: 'error', code: 'test', message: 'After the drop.' })
    await until(() => opens === 2 && link.isOpen)
    await until(() => events.some(event => event.type === 'error'))
    expect(closed).toBe(false)
    link.close()
    expect(closed).toBe(true)
    server.close()
  })
})
