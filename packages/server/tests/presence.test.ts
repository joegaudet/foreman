// Presence (ADR 0126): the server sends a `presence` event when a user joins the room of a
// session, and when a user leaves it. Dovetail reports no leave, so a connection that sends
// nothing for the presence timeout leaves (the client sends a ping on each heartbeat).
import { describe, expect, it } from 'vitest'
import type { ClientTransport, ServerMessage } from '@dovetail-ts/protocol'
import { FakeClock, FakeHub } from '@dovetail-ts/test-support'
import type { PresenceEvent } from '@foreman-ts/protocol'
import { sessionRoom } from '../src/index.ts'
import { idOf, send, testServer, until } from './helpers.ts'
import type { TestServer } from './helpers.ts'

async function client(server: TestServer, token: string) {
  const hub = new FakeHub()
  hub.onConnection(peer => server.dovetail.accept(peer))
  const transport: ClientTransport = hub.connect()
  const messages: ServerMessage[] = []
  transport.onMessage(message => messages.push(message))
  await transport.open()
  transport.send({ type: 'hello', versions: [1], token })
  await until(() => messages.some(message => message.type === 'welcome'))
  const request = async (message: {
    type: 'join' | 'leave' | 'ping'
    id: string
    room?: string
  }) => {
    transport.send(message as Parameters<ClientTransport['send']>[0])
    await until(() => messages.some(m => 'ref' in m && m.ref === message.id))
  }
  return { transport, request }
}

async function setup() {
  const clock = new FakeClock(Date.now())
  const server = testServer({ dovetail: { clock }, presenceTimeoutMs: 1000 })
  const presence: PresenceEvent[] = []
  server.bridge.onEvent(event => {
    if (event.type === 'presence') presence.push(event)
  })
  const session = idOf(
    await send(server, 'POST', '/foreman/sessions', {
      body: { data: { type: 'session', attributes: { mode: 'strict' } } },
    }),
  )
  const members = () => presence.at(-1)?.members.map(member => member.id) ?? []
  return { clock, server, presence, session, members }
}

describe('presence', () => {
  it('sends the members when a user joins and when a user leaves', async () => {
    const { server, session, members, presence } = await setup()
    const alice = await client(server, 'alice')
    await alice.request({ type: 'join', id: 'j1', room: sessionRoom(session) })
    await until(() => members().includes('alice'))
    expect(presence.at(-1)).toMatchObject({
      members: [{ id: 'alice', kind: 'user' }],
      holder: null,
    })
    const bob = await client(server, 'bob')
    await bob.request({ type: 'join', id: 'j2', room: sessionRoom(session) })
    await until(() => members().length === 2)
    await bob.request({ type: 'leave', id: 'l1', room: sessionRoom(session) })
    await until(() => members().length === 1)
    expect(members()).toEqual(['alice'])
  })

  it('makes a user leave after the presence timeout with no message', async () => {
    const { clock, server, session, members } = await setup()
    const alice = await client(server, 'alice')
    const bob = await client(server, 'bob')
    await alice.request({ type: 'join', id: 'j1', room: sessionRoom(session) })
    await bob.request({ type: 'join', id: 'j2', room: sessionRoom(session) })
    await until(() => members().length === 2)
    clock.tick(600)
    await alice.request({ type: 'ping', id: 'p1' })
    clock.tick(600)
    await until(() => members().length === 1)
    expect(members()).toEqual(['alice'])
  })

  it('makes a user leave when the connection closes', async () => {
    const { server, session, members } = await setup()
    const alice = await client(server, 'alice')
    await alice.request({ type: 'join', id: 'j1', room: sessionRoom(session) })
    await until(() => members().length === 1)
    alice.transport.close()
    await until(() => members().length === 0)
  })
})
