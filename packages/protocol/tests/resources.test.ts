import { describe, expect, it } from 'vitest'
import { API_BASE, RESOURCES, RESOURCE_TYPES, resourcePath } from '../src/index.ts'
import type { ProviderResource, SessionResource } from '../src/index.ts'

describe('the JSON:API resources', () => {
  it('has the fourteen resource types of docs/protocol.md', () => {
    expect(RESOURCE_TYPES).toEqual([
      'session',
      'turn',
      'message',
      'tool-call',
      'tool',
      'rule',
      'skill',
      'agent',
      'provider',
      'mcp-server',
      'hook',
      'livery',
      'approval',
      'budget',
    ])
    expect(Object.keys(RESOURCES)).toEqual(RESOURCE_TYPES)
  })

  it('gives each type a collection path under the API base', () => {
    expect(API_BASE).toBe('/foreman')
    expect(resourcePath('session')).toBe('/foreman/sessions')
    expect(resourcePath('tool-call')).toBe('/foreman/tool-calls')
    expect(resourcePath('mcp-server')).toBe('/foreman/mcp-servers')
    expect(resourcePath('livery')).toBe('/foreman/liveries')
    expect(resourcePath('livery', 'l1')).toBe('/foreman/liveries/l1')
  })

  it('gives a provider a credential reference, and never a secret', () => {
    const names = Object.keys(RESOURCES.provider.attributes)
    expect(names).toContain('credentialRef')
    for (const name of names) expect(name).not.toMatch(/key|secret|token|password/i)
  })

  it('marks the attributes that only the server sets as read-only', () => {
    expect(RESOURCES.session.attributes.state).toMatchObject({ readOnly: true })
    expect(RESOURCES.turn.attributes.usage).toMatchObject({ readOnly: true })
    expect(RESOURCES['tool-call'].attributes.state).toMatchObject({ readOnly: true })
    expect(RESOURCES.session.attributes.title).not.toHaveProperty('readOnly')
  })

  it('names the related type of each relationship', () => {
    expect(RESOURCES.turn.relationships).toEqual({
      session: { type: 'session', many: false },
      parent: { type: 'turn', many: false, nullable: true },
      messages: { type: 'message', many: true, readOnly: true },
      toolCalls: { type: 'tool-call', many: true, readOnly: true },
    })
    for (const definition of Object.values(RESOURCES))
      for (const relationship of Object.values(definition.relationships))
        expect(RESOURCE_TYPES).toContain(relationship.type)
  })

  it('types a resource object', () => {
    const session: SessionResource = {
      type: 'session',
      id: 's1',
      attributes: {
        title: 'Plan the trip',
        mode: 'strict',
        state: 'idle',
        createdAt: '2026-12-03T10:00:00.000Z',
        updatedAt: '2026-12-03T10:00:00.000Z',
      },
      relationships: {
        agents: { data: [{ type: 'agent', id: 'a1' }] },
        livery: { data: null },
      },
    }
    const provider: ProviderResource = {
      type: 'provider',
      id: 'p1',
      attributes: {
        name: 'Anthropic',
        kind: 'anthropic',
        baseUrl: null,
        credentialRef: 'vault:anthropic',
      },
    }
    expect([session.type, provider.type]).toEqual(['session', 'provider'])
  })
})
