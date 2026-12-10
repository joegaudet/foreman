import { describe, expect, it } from 'vitest'
import { httpSkillStore } from '@foreman-ts/store-http'
import { FakeProvider } from '@foreman-ts/test-support'
import { loopAgents, skillIndex } from '../src/index.ts'
import { agentTurn, idOf, send, testServer } from './helpers.ts'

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

  it('give a LoopAgent the load_skill tool, for the skills of its index only', async () => {
    const provider = new FakeProvider([
      FakeProvider.toolCall('load_skill', { name: 'pdf' }, 'c1'),
      FakeProvider.toolCall('load_skill', { name: 'deploy' }, 'c2'),
      FakeProvider.text('Done'),
    ])
    const server = testServer({ agents: loopAgents({ createProvider: () => provider }) })
    await server.registry.putSkill({
      name: 'pdf',
      description: 'Reads PDF.',
      body: 'Use pdftotext.',
    })
    await server.registry.putSkill({ name: 'deploy', description: 'Deploys.', body: 'x' })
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
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: {
          data: {
            type: 'session',
            attributes: { mode: 'strict', skills: { enabled: [], disabled: ['deploy'] } },
          },
        },
      }),
    )
    const turn = idOf(
      await send(server, 'POST', '/foreman/turns', {
        body: {
          data: {
            type: 'turn',
            attributes: { author: 'agent', authorId: agent.id },
            relationships: { session: { data: { type: 'session', id: session } } },
          },
        },
      }),
    )
    await server.runtime.settled(turn)
    expect(provider.requests[0]?.tools?.map(tool => tool.name)).toContain('load_skill')
    expect(provider.requests[1]?.messages.at(-1)?.content).toEqual([
      { type: 'tool-result', id: 'c1', result: '<skill name="pdf">\nUse pdftotext.\n</skill>' },
    ])
    expect(provider.requests[2]?.messages.at(-1)?.content).toEqual([
      {
        type: 'tool-result',
        id: 'c2',
        result: 'No skill has the name "deploy".',
        isError: true,
      },
    ])
  })

  it('use the skill lists of the session: enabled names go in, disabled names go out', async () => {
    const server = testServer()
    await server.registry.putSkill({ name: 'pdf', description: 'Reads PDF files.', body: 'x' })
    await server.registry.putSkill({ name: 'deploy', description: 'Deploys.', body: 'x' })
    await server.registry.putSkill({ name: 'notes', description: 'Notes.', body: 'x' })
    const notes = (await server.registry.list('skill')).find(s => s.attributes.name === 'notes')
    await server.registry.resources.patch('skill', notes?.id ?? '', { enabled: false })
    const agent = await server.registry.create('agent', {
      data: { type: 'agent', attributes: { name: 'Reader', kind: 'loop' } },
    })
    const session = await server.resources.create('session', {
      data: {
        type: 'session',
        attributes: { mode: 'strict', skills: { enabled: ['notes'], disabled: ['deploy'] } },
      },
    })
    const index = await skillIndex(agent, server.registry, session)
    expect(index.map(entry => entry.name).sort()).toEqual(['notes', 'pdf'])
  })
})
