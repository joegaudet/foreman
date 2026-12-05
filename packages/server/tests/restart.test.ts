// The machines after a restart (ADR 0101, ADR 0124). The server keeps a snapshot of each
// machine. A new server on the same stores restores them, and an approval answer resumes the
// tool call that waits for it.
import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@foreman-ts/protocol'
import { MemoryRecordStore } from '@foreman-ts/registry'
import { MemorySnapshotStore } from '../src/index.ts'
import { agentTurn, idOf, send, testServer } from './helpers.ts'
import type { TestServer } from './helpers.ts'

async function data(server: TestServer, path: string) {
  return (await send(server, 'GET', path)).body as {
    data: { id: string; attributes: Record<string, unknown> }[]
  }
}

async function attributes(server: TestServer, path: string) {
  const sent = await send(server, 'GET', path)
  return (sent.body as { data: { attributes: Record<string, unknown> } }).data.attributes
}

/** A server with a turn that waits for the approval of the tool `search`, and its stores. */
async function waitingTurn() {
  const store = new MemoryRecordStore()
  const snapshots = new MemorySnapshotStore()
  const first = testServer({
    store,
    snapshots,
    tools: { search: () => 'found' },
    runTurn: async run => {
      await run.callTool({ name: 'search', arguments: { q: 'x' } })
    },
  })
  const ids = await agentTurn(first, { tools: [{ name: 'search', approval: 'ask' }] })
  let approval = ''
  for (let i = 0; i < 100 && approval === ''; i++) {
    await new Promise(resolve => setTimeout(resolve, 1))
    approval = (await data(first, '/foreman/approvals')).data[0]?.id ?? ''
  }
  return { store, snapshots, first, approval, ...ids }
}

describe('a restart', () => {
  it('restores the session machine with its holder', async () => {
    const { store, snapshots, first, session, agent } = await waitingTurn()
    first.close()
    const second = testServer({ store, snapshots })
    const machine = await second.runtime.machineOf(session)
    expect([machine.state.value, machine.holder]).toEqual(['agentTurn', agent])
    const busy = await send(second, 'POST', '/foreman/turns', {
      body: {
        data: {
          type: 'turn',
          attributes: { author: 'user', authorId: 'alice' },
          relationships: { session: { data: { type: 'session', id: session } } },
        },
      },
    })
    expect(busy.status).toBe(409)
  })

  it('resumes the tool call at the approval answer, and the session goes idle', async () => {
    const { store, snapshots, first, approval, session, turn } = await waitingTurn()
    first.close()
    const second = testServer({ store, snapshots, tools: { search: () => 'found' } })
    const events: SessionEvent[] = []
    second.bridge.onEvent(event => events.push(event))
    const answered = await send(second, 'PATCH', `/foreman/approvals/${approval}`, {
      body: { data: { type: 'approval', id: approval, attributes: { answer: 'approve' } } },
    })
    expect(answered.status).toBe(200)
    expect(events.find(event => event.type === 'tool.resume')).toMatchObject({
      turn,
      approval,
      approved: true,
    })
    expect((await data(second, `/foreman/tool-calls?filter[turn]=${turn}`)).data).toMatchObject([
      { attributes: { state: 'succeeded', result: 'found' } },
    ])
    // Nothing runs the model of the turn after a restart, so the turn ends with an error.
    expect(await attributes(second, `/foreman/turns/${turn}`)).toMatchObject({
      state: 'error',
      endedAt: expect.any(String),
    })
    expect(await attributes(second, `/foreman/sessions/${session}`)).toMatchObject({
      state: 'idle',
    })
  })

  it('stops a turn that no process runs', async () => {
    const { store, snapshots, first, session, turn } = await waitingTurn()
    first.close()
    const second = testServer({ store, snapshots })
    const stopped = await send(second, 'POST', `/foreman/turns/${turn}/stop`)
    expect(stopped.body).toMatchObject({ data: { attributes: { state: 'cancelled' } } })
    expect((await data(second, `/foreman/tool-calls?filter[turn]=${turn}`)).data).toMatchObject([
      { attributes: { state: 'cancelled' } },
    ])
    expect(await attributes(second, `/foreman/sessions/${session}`)).toMatchObject({
      state: 'idle',
    })
    expect(idOf(stopped)).toBe(turn)
  })
})
