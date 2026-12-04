// Memory in the server (ADR 0072, ADR 0125): when the host gives a memory store, each core
// Agent recalls and writes memories in the scope of its session and user.
import { describe, expect, it } from 'vitest'
import { LoopAgent } from '@foreman-ts/core'
import { HashEmbedder, InMemoryMemoryStore } from '@foreman-ts/memory'
import { FakeProvider } from '@foreman-ts/test-support'
import { idOf, send, testServer } from './helpers.ts'
import type { TestServer } from './helpers.ts'

async function userTurn(server: TestServer, session: string, text: string) {
  const turn = idOf(
    await send(server, 'POST', '/foreman/turns', {
      body: {
        data: {
          type: 'turn',
          attributes: { author: 'user', authorId: 'alice' },
          relationships: { session: { data: { type: 'session', id: session } } },
        },
      },
    }),
  )
  await send(server, 'POST', '/foreman/messages', {
    body: {
      data: {
        type: 'message',
        attributes: { role: 'user', parts: [{ type: 'text', text }] },
        relationships: { turn: { data: { type: 'turn', id: turn } } },
      },
    },
  })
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

async function setup(config: Record<string, unknown> = {}) {
  const memory = new InMemoryMemoryStore({ embedder: new HashEmbedder() })
  const provider = new FakeProvider([FakeProvider.text('Hello, Ada.'), FakeProvider.text('Ada.')])
  const server = testServer({
    memory,
    agents: (agent, { tools }) =>
      new LoopAgent({ name: agent.attributes.name, provider, model: 'fake', tools }),
  })
  const agent = idOf(
    await send(server, 'POST', '/foreman/agents', {
      body: { data: { type: 'agent', attributes: { name: 'Helper', kind: 'loop', config } } },
    }),
  )
  const session = idOf(
    await send(server, 'POST', '/foreman/sessions', {
      body: { data: { type: 'session', attributes: { mode: 'strict' } } },
    }),
  )
  return { memory, provider, server, agent, session }
}

describe('memory in the server', () => {
  it('writes each turn into the memory store, and recalls it in the next turn', async () => {
    const { memory, provider, server, agent, session } = await setup()
    await userTurn(server, session, 'My name is Ada.')
    await agentTurnIn(server, session, agent)
    const hits = await memory.search('Ada', { scope: { session, user: 'alice' } })
    expect(hits.map(hit => hit.memory.text)).toContain('My name is Ada.')

    await userTurn(server, session, 'What is my name, Ada?')
    await agentTurnIn(server, session, agent)
    const last = provider.requests[1]?.messages.at(-1)
    const text = last?.content.map(part => (part.type === 'text' ? part.text : '')).join('\n')
    expect(text).toContain('# Memories')
  })

  it('does not use memory for an agent with config.memory false', async () => {
    const { memory, server, agent, session } = await setup({ memory: false })
    await userTurn(server, session, 'My name is Ada.')
    await agentTurnIn(server, session, agent)
    expect(await memory.search('Ada', { scope: { session } })).toEqual([])
  })
})
