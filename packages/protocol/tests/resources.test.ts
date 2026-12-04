import { describe, expect, it } from 'vitest'
import {
  API_BASE,
  OPTIONAL_ATTRIBUTES,
  RESOURCES,
  RESOURCE_TYPES,
  TURN_MODES,
  resourcePath,
} from '../src/index.ts'
import type { ProviderResource, SessionResource } from '../src/index.ts'

describe('the JSON:API resources', () => {
  it('has the fifteen resource types of docs/protocol.md', () => {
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
      'attachment',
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
      agents: { type: 'agent', many: true },
    })
    expect(RESOURCES.attachment.relationships).toEqual({
      session: { type: 'session', many: false },
    })
    for (const definition of Object.values(RESOURCES))
      for (const relationship of Object.values(definition.relationships))
        expect(RESOURCE_TYPES).toContain(relationship.type)
  })

  it('gives a session its skill toggles and its token and cost totals', () => {
    const { skills, usage, costUsd } = RESOURCES.session.attributes
    expect(skills).not.toHaveProperty('readOnly')
    expect(skills).toMatchObject({
      type: 'object',
      required: ['enabled', 'disabled'],
      additionalProperties: false,
    })
    expect(usage).toEqual({ $ref: '#/components/schemas/Usage', readOnly: true })
    expect(costUsd).toEqual({ type: 'number', minimum: 0, readOnly: true })
  })

  it('gives a turn its start and end times and the mode of a multi-agent turn', () => {
    const { startedAt, endedAt, mode } = RESOURCES.turn.attributes
    expect(startedAt).toEqual({ type: ['string', 'null'], format: 'date-time', readOnly: true })
    expect(endedAt).toEqual(startedAt)
    expect(mode).toEqual({ type: ['string', 'null'], enum: [...TURN_MODES, null] })
  })

  it('defines the attachment resource: the file of a session', () => {
    const { attributes } = RESOURCES.attachment
    expect(RESOURCES.attachment.plural).toBe('attachments')
    expect(Object.keys(attributes)).toEqual(['name', 'mediaType', 'size', 'url', 'createdAt'])
    expect(attributes.size).toMatchObject({ readOnly: true })
    expect(attributes.url).toMatchObject({ readOnly: true })
  })

  it('lists the attributes that a server can leave out until it supports them', () => {
    expect(OPTIONAL_ATTRIBUTES).toEqual({
      session: ['skills', 'usage', 'costUsd'],
      turn: ['startedAt', 'endedAt', 'mode'],
    })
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
