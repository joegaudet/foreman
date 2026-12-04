// The order of the history (ADR 0113). Two messages with the same `createdAt` keep the order
// of the turn: a store can list its records in any order, so the server must not lose a tool
// call when its assistant message and its tool message have the same millisecond.
import { describe, expect, it } from 'vitest'
import type { ResourceType } from '@foreman-ts/protocol'
import type { RecordOf } from '@foreman-ts/registry'
import { LoopAgent } from '@foreman-ts/core'
import { MemoryRecordStore } from '@foreman-ts/registry'
import { FakeProvider } from '@foreman-ts/test-support'
import { idOf, send, testServer } from './helpers.ts'
import type { TestServer } from './helpers.ts'

/** A store that lists its records in reverse order, as a SQL store with no `ORDER BY` can. */
class ReversedStore extends MemoryRecordStore {
  override async list<T extends ResourceType>(type: T): Promise<RecordOf<T>[]> {
    return (await super.list(type)).reverse()
  }
}

async function agentTurnIn(server: TestServer, session: string, agent: string) {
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
  await server.runtime.settled(turn)
}

describe('the order of the history', () => {
  it('keeps a tool call before its result when both have the same millisecond', async () => {
    const provider = new FakeProvider([
      FakeProvider.toolCall('echo', { x: 1 }),
      FakeProvider.text('Done.'),
      FakeProvider.text('Again.'),
    ])
    const server = testServer({
      store: new ReversedStore(),
      clock: () => new Date('2026-12-04T00:00:00.000Z'),
      tools: { echo: args => args },
      agents: (agent, { tools }) =>
        new LoopAgent({ name: agent.attributes.name, provider, model: 'fake', tools }),
    })
    await send(server, 'POST', '/foreman/tools', {
      body: {
        data: {
          type: 'tool',
          attributes: { name: 'echo', approval: 'auto', execution: 'server' },
        },
      },
    })
    const agent = idOf(
      await send(server, 'POST', '/foreman/agents', {
        body: {
          data: {
            type: 'agent',
            attributes: { name: 'Helper', kind: 'loop', config: { memory: false } },
          },
        },
      }),
    )
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    await agentTurnIn(server, session, agent)
    await agentTurnIn(server, session, agent)
    const messages = provider.requests[2]?.messages ?? []
    expect(messages.map(message => message.content.map(part => part.type))).toEqual([
      ['tool-call'],
      ['tool-result'],
      ['text'],
    ])
  })
})
