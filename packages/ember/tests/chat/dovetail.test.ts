import { describe, expect, it } from 'vitest'
import { ForemanFeed } from '../../src/chat/dovetail.ts'
import type { FeedOp, SyncClientLike, SyncStateLike } from '../../src/chat/dovetail.ts'
import type { ChatSink } from '../../src/chat/connection.ts'

/** A sink that keeps what the feed gives to one session. */
function recorder() {
  const got = { events: [] as unknown[], resources: [] as unknown[], online: [] as boolean[] }
  const sink: ChatSink = {
    event: raw => got.events.push(raw),
    resource: raw => got.resources.push(raw),
    online: open => got.online.push(open),
  }
  return { got, sink }
}

/** A fake of the parts of a Dovetail SyncClient that the feed uses. */
interface FakeClient extends SyncClientLike {
  state: SyncStateLike
  rooms: string[]
  writes: { room: string; op: FeedOp }[]
  change(state: SyncStateLike): void
}

function fakeClient(): FakeClient {
  const listeners = new Set<(state: SyncStateLike) => void>()
  const client: FakeClient = {
    state: { online: true, connection: 'open' },
    rooms: [],
    writes: [],
    onChange(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    subscribe(room) {
      client.rooms.push(room)
      return () => {
        client.rooms = client.rooms.filter(other => other !== room)
      }
    },
    async write(room, op) {
      client.writes.push({ room, op })
      return `w${client.writes.length}`
    },
    change(state) {
      client.state = state
      for (const listener of listeners) listener(state)
    },
  }
  return client
}

/** A fetch that answers each request with a JSON:API resource, and keeps the requests. */
function fakeFetch(status = 201) {
  const requests: { method: string; url: string; body: unknown; headers: Headers }[] = []
  let n = 0
  const fetch = async (url: string, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : null
    requests.push({ method: init.method ?? 'GET', url, body, headers: new Headers(init.headers) })
    n += 1
    if (status >= 400) {
      return new Response(JSON.stringify({ errors: [{ status: String(status), detail: 'No.' }] }), {
        status,
      })
    }
    const type = url.split('/').at(-1)?.replace(/s$/, '') ?? 'x'
    return new Response(JSON.stringify({ data: { type, id: `${type}-${n}`, attributes: {} } }), {
      status,
    })
  }
  return { fetch, requests }
}

const upsert = (data: unknown, included: unknown[] = []): FeedOp => ({
  op: 'upsert',
  document: { data, included },
})

describe('ForemanFeed.sink', () => {
  it('gives the events of the feed to the session of the event, and each op to the inner sink', () => {
    const feed = new ForemanFeed()
    const inner: FeedOp[] = []
    const sink = feed.sink({ apply: (op: FeedOp) => inner.push(op) })
    const a = recorder()
    const b = recorder()
    feed.attach('s1', a.sink)
    feed.attach('s2', b.sink)
    const event = {
      v: 1,
      session: 's1',
      seq: 0,
      at: 'x',
      type: 'presence',
      members: [],
      holder: null,
    }
    const op = upsert({ type: 'foreman-event', id: 's1:0', attributes: { event } })
    sink.apply(op)
    expect(a.got.events).toEqual([event])
    expect(b.got.events).toEqual([])
    expect(inner).toEqual([op])
  })

  it('gives each resource to the session of its turn, and waits for a turn that it does not know', () => {
    const feed = new ForemanFeed()
    const sink = feed.sink()
    const a = recorder()
    feed.attach('s1', a.sink)
    const message = {
      type: 'message',
      id: 'm1',
      attributes: { role: 'user', parts: [] },
      relationships: { turn: { data: { type: 'turn', id: 't1' } } },
    }
    sink.apply(upsert(message))
    expect(a.got.resources).toEqual([])
    const turn = {
      type: 'turn',
      id: 't1',
      attributes: { author: 'user', authorId: 'ana' },
      relationships: { session: { data: { type: 'session', id: 's1' } } },
    }
    sink.apply(upsert([turn], [{ type: 'session', id: 's1', attributes: { mode: 'strict' } }]))
    expect(a.got.resources.map(r => (r as { type: string }).type)).toEqual([
      'turn',
      'message',
      'session',
    ])
  })

  it('keeps the properties of the inner sink', () => {
    const feed = new ForemanFeed()
    const inner = { apply: (_op: FeedOp) => undefined, peek: () => 'cached' }
    expect(feed.sink(inner).peek()).toBe('cached')
  })
})

describe('ForemanFeed.connection', () => {
  it('joins the room of the session and reports the connection state', () => {
    const feed = new ForemanFeed()
    const client = fakeClient()
    const { fetch } = fakeFetch()
    const connection = feed.connection({ session: 's1', user: 'ana', client, fetch })
    const a = recorder()
    const stop = connection.connect(a.sink)
    expect(client.rooms).toEqual(['session:s1'])
    client.change({ online: false, connection: 'offline' })
    client.change({ online: true, connection: 'open' })
    expect(a.got.online).toEqual([true, false, true])
    stop()
    expect(client.rooms).toEqual([])
  })

  it('sends a message as a user turn, its message and an agent turn (ADR 0027)', async () => {
    const feed = new ForemanFeed()
    const { fetch, requests } = fakeFetch()
    const connection = feed.connection({
      session: 's1',
      user: 'ana',
      client: fakeClient(),
      fetch,
      baseUrl: 'https://api.example.com',
      getToken: () => 'secret',
    })
    await connection.send({
      type: 'message',
      text: 'Hello',
      parent: 't0',
      agents: ['planner'],
      attachments: [
        { name: 'a.csv', mediaType: 'text/csv', url: 'https://files.example.com/a.csv' },
      ],
    })
    expect(requests.map(r => `${r.method} ${r.url}`)).toEqual([
      'POST https://api.example.com/foreman/turns',
      'POST https://api.example.com/foreman/messages',
      'POST https://api.example.com/foreman/turns',
    ])
    expect(requests[0]?.headers.get('authorization')).toBe('Bearer secret')
    expect(requests[0]?.headers.get('content-type')).toBe('application/vnd.api+json')
    expect(requests[0]?.body).toEqual({
      data: {
        type: 'turn',
        attributes: { author: 'user', authorId: 'ana' },
        relationships: {
          session: { data: { type: 'session', id: 's1' } },
          parent: { data: { type: 'turn', id: 't0' } },
        },
      },
    })
    expect(requests[1]?.body).toEqual({
      data: {
        type: 'message',
        attributes: {
          role: 'user',
          parts: [
            { type: 'text', text: 'Hello' },
            {
              type: 'file',
              name: 'a.csv',
              mediaType: 'text/csv',
              url: 'https://files.example.com/a.csv',
            },
          ],
        },
        relationships: { turn: { data: { type: 'turn', id: 'turn-1' } } },
      },
    })
    expect(requests[2]?.body).toEqual({
      data: {
        type: 'turn',
        attributes: { author: 'agent', authorId: 'planner' },
        relationships: {
          session: { data: { type: 'session', id: 's1' } },
          parent: { data: { type: 'turn', id: 'turn-1' } },
        },
      },
    })
  })

  it('regenerates, answers and changes the mode over HTTP', async () => {
    const feed = new ForemanFeed()
    const { fetch, requests } = fakeFetch(200)
    const connection = feed.connection({ session: 's1', user: 'ana', client: fakeClient(), fetch })
    await connection.send({ type: 'regenerate', turn: 'a1', parent: 'u1', agent: 'coder' })
    await connection.send({ type: 'answer', approval: 'p1', answer: 'approve' })
    await connection.send({ type: 'mode', mode: 'handoff' })
    expect(requests.map(r => `${r.method} ${r.url}`)).toEqual([
      'POST /foreman/turns',
      'PATCH /foreman/approvals/p1',
      'PATCH /foreman/sessions/s1',
    ])
    expect(requests[1]?.body).toEqual({
      data: { type: 'approval', id: 'p1', attributes: { answer: 'approve' } },
    })
    expect(requests[2]?.body).toEqual({
      data: { type: 'session', id: 's1', attributes: { mode: 'handoff' } },
    })
  })

  it('sends a tool result as a Dovetail write of a foreman-event (ADR 0026)', async () => {
    const feed = new ForemanFeed()
    const client = fakeClient()
    const connection = feed.connection({
      session: 's1',
      user: 'ana',
      client,
      fetch: fakeFetch().fetch,
    })
    await connection.send({ type: 'tool-result', toolCall: 'c1', ok: true, result: { n: 1 } })
    const write = client.writes[0]
    expect(write?.room).toBe('session:s1')
    expect(write?.op).toMatchObject({
      op: 'upsert',
      document: {
        data: {
          type: 'foreman-event',
          attributes: {
            event: {
              v: 1,
              session: 's1',
              seq: 0,
              type: 'tool.result',
              toolCall: 'c1',
              ok: true,
              result: { n: 1 },
            },
          },
        },
      },
    })
  })

  it('rejects with the detail of a JSON:API error, and with a note for stop', async () => {
    const feed = new ForemanFeed()
    const connection = feed.connection({
      session: 's1',
      user: 'ana',
      client: fakeClient(),
      fetch: fakeFetch(422).fetch,
    })
    await expect(connection.send({ type: 'mode', mode: 'strict' })).rejects.toThrow('No.')
    await expect(connection.send({ type: 'stop' })).rejects.toThrow(/no HTTP route to stop/)
  })
})
