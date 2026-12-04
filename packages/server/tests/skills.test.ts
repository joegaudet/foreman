import { describe, expect, it } from 'vitest'
import { httpSkillStore } from '@foreman-ts/store-http'
import { FakeProvider } from '@foreman-ts/test-support'
import { loopAgents } from '../src/index.ts'
import { agentTurn, testServer } from './helpers.ts'

describe('the skills of the server', () => {
  it('serve the HTTP skill store of @foreman-ts/store-http', async () => {
    const server = testServer()
    const store = httpSkillStore({
      baseUrl: 'http://foreman.test',
      headers: { authorization: 'Bearer alice' },
      fetch: (input, init) => server.fetch(new Request(input, init)),
    })
    const skill = { name: 'pdf', description: 'Reads PDF files.', body: 'Use pdftotext.' }
    expect((await store.put(skill)).version).toBe(1)
    expect(await store.get('pdf')).toMatchObject({ skill: { ...skill }, version: 1 })
    expect((await store.put({ ...skill, body: 'New.' })).version).toBe(2)
    expect((await store.list()).map(summary => summary.name)).toEqual(['pdf'])
    await store.delete('pdf')
    expect(await store.get('pdf')).toBeUndefined()
  })

  it('give the skill index of the registry to a LoopAgent', async () => {
    const provider = new FakeProvider([FakeProvider.text('Hi')])
    const server = testServer({
      agents: loopAgents({ createProvider: () => provider }),
    })
    await server.registry.putSkill({ name: 'pdf', description: 'Reads PDF files.', body: 'x' })
    const providerId = (
      await server.registry.create('provider', {
        data: { type: 'provider', attributes: { name: 'Fake', kind: 'openai' } },
      })
    ).id
    const agent = await server.registry.create('agent', {
      data: {
        type: 'agent',
        attributes: { name: 'Reader', kind: 'loop', model: 'fake' },
        relationships: { provider: { data: { type: 'provider', id: providerId } } },
      },
    })
    const { turn } = await agentTurn(server, { agent: agent.id })
    await server.runtime.settled(turn)
    const system = provider.requests[0]?.system?.map(block => block.text).join('\n') ?? ''
    expect(system).toContain('pdf')
    expect(system).toContain('Reads PDF files.')
  })
})
