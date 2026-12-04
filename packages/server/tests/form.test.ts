// The form human step on the Node server (ADR 0158, ADR 0109). A `form` request of a core
// Agent becomes an `approval` of the kind `form` with the field names. The answer of the
// person goes back to the agent, and the turn resumes.
import { describe, expect, it } from 'vitest'
import { runAgentTurn } from '@foreman-ts/core'
import type { Agent, FormAnswer } from '@foreman-ts/core'
import { MemoryRecordStore } from '@foreman-ts/registry'
import { MemorySnapshotStore } from '../src/index.ts'
import { idOf, send, testServer } from './helpers.ts'

interface Approval {
  id: string
  attributes: { kind: string; prompt: string; options: string[] | null; state: string }
}

/** An agent that asks for a form and keeps the answer. */
function formAgent(answers: FormAnswer[]): Agent {
  return {
    name: 'Planner',
    run: (input, options) =>
      runAgentTurn(input, options ?? {}, {}, async function* (turn) {
        const answer = yield* turn.askForm('f1', 'Which city?', {
          type: 'object',
          properties: { city: { type: 'string' }, days: { type: 'integer' } },
        })
        answers.push(answer)
        yield* turn.text('Thanks.')
      }),
  }
}

async function start(
  answers: FormAnswer[],
  stores: { store?: MemoryRecordStore; snapshots?: MemorySnapshotStore } = {},
) {
  const server = testServer({ ...stores, agents: () => formAgent(answers) })
  const agent = idOf(
    await send(server, 'POST', '/foreman/agents', {
      body: { data: { type: 'agent', attributes: { name: 'Planner', kind: 'loop', config: {} } } },
    }),
  )
  const session = idOf(
    await send(server, 'POST', '/foreman/sessions', {
      body: { data: { type: 'session', attributes: { mode: 'strict' } } },
    }),
  )
  const turn = idOf(
    await send(server, 'POST', '/foreman/turns', {
      body: {
        data: {
          type: 'turn',
          attributes: { author: 'agent', authorId: agent },
          relationships: { session: { data: { type: 'session', id: session } } },
        },
      },
    }),
  )
  let approvals: Approval[] = []
  for (let i = 0; i < 50 && approvals.length === 0; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
    const listed = (await send(server, 'GET', '/foreman/approvals')).body as { data?: Approval[] }
    approvals = listed.data ?? []
  }
  return { server, turn, session, approval: approvals[0] }
}

async function answer(server: ReturnType<typeof testServer>, id: string, value: unknown) {
  return send(server, 'PATCH', `/foreman/approvals/${id}`, {
    body: { data: { type: 'approval', id, attributes: { answer: value } } },
  })
}

describe('the form human step', () => {
  it('makes an approval of the kind form, and gives the values to the agent', async () => {
    const answers: FormAnswer[] = []
    const { server, turn, approval } = await start(answers)
    expect(approval?.attributes).toMatchObject({
      kind: 'form',
      prompt: 'Which city?',
      options: ['city', 'days'],
      state: 'pending',
    })
    const turnState = await send(server, 'GET', `/foreman/turns/${turn}`)
    expect(turnState.body).toMatchObject({
      data: { attributes: { state: 'awaitingHuman', humanKind: 'form' } },
    })
    expect((await answer(server, approval?.id ?? '', { city: 'Paris' })).status).toBe(200)
    await server.runtime.settled(turn)
    expect(answers).toEqual([{ submitted: true, values: { city: 'Paris' } }])
    const done = await send(server, 'GET', `/foreman/turns/${turn}`)
    expect(done.body).toMatchObject({ data: { attributes: { state: 'done' } } })
  })

  it('gives no values when the person does not submit the form', async () => {
    const answers: FormAnswer[] = []
    const { server, turn, approval } = await start(answers)
    await answer(server, approval?.id ?? '', null)
    await server.runtime.settled(turn)
    expect(answers).toEqual([{ submitted: false }])
  })

  it('ends the turn and frees the session when a form is answered after a restart', async () => {
    const store = new MemoryRecordStore()
    const snapshots = new MemorySnapshotStore()
    const { server: first, turn, session, approval } = await start([], { store, snapshots })
    first.close()
    const second = testServer({ store, snapshots })
    expect((await answer(second, approval?.id ?? '', { city: 'Paris' })).status).toBe(200)
    const ended = await send(second, 'GET', `/foreman/turns/${turn}`)
    expect(ended.body).toMatchObject({
      data: { attributes: { state: 'error', endedAt: expect.any(String) } },
    })
    const idle = await send(second, 'GET', `/foreman/sessions/${session}`)
    expect(idle.body).toMatchObject({ data: { attributes: { state: 'idle' } } })
  })
})
