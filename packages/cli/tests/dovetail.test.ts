import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@foreman-ts/protocol'
import { DovetailLink, parseSseText } from '../src/index.ts'
import { BASE_URL, TOKEN, fetchOf, testServer, until } from './helpers.ts'
import type { TestServer } from './helpers.ts'

async function session(server: TestServer) {
  const record = await server.resources.create('session', {
    data: { type: 'session', attributes: { mode: 'strict' } },
  })
  await server.runtime.opened(record)
  return record.id
}

describe('parseSseText', () => {
  it('reads the events of an SSE stream, in parts', () => {
    const events: { event: string; data: string }[] = []
    const parser = parseSseText(event => events.push(event))
    parser('event: open\ndata: {"a"')
    parser(':1}\n\n: ping\n\ndata: one\ndata: two\r\n\r\n')
    expect(events).toEqual([
      { event: 'open', data: '{"a":1}' },
      { event: 'message', data: 'one\ntwo' },
    ])
  })
})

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
