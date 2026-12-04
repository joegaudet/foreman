import { describe, expect, it } from 'vitest'
import { RESOURCES } from '@foreman-ts/protocol'
import { CHAT_RESOURCE_TYPES, schemaFields } from '../../src/chat/schema-fields.ts'
import { foremanSchemas } from '../../src/chat/resources.ts'

describe('schemaFields', () => {
  it('makes a field for each attribute, and a sync relationship to each chat resource', () => {
    expect(schemaFields('turn', RESOURCES.turn)).toEqual([
      { kind: 'field', name: 'state' },
      { kind: 'field', name: 'author' },
      { kind: 'field', name: 'authorId' },
      { kind: 'field', name: 'humanKind' },
      { kind: 'field', name: 'usage' },
      { kind: 'field', name: 'costUsd' },
      { kind: 'field', name: 'createdAt' },
      { kind: 'field', name: 'startedAt' },
      { kind: 'field', name: 'endedAt' },
      { kind: 'field', name: 'mode' },
      {
        kind: 'belongsTo',
        name: 'session',
        type: 'session',
        options: { async: false, inverse: null, linksMode: true },
      },
      {
        kind: 'belongsTo',
        name: 'parent',
        type: 'turn',
        options: { async: false, inverse: null, linksMode: true },
      },
      {
        kind: 'hasMany',
        name: 'messages',
        type: 'message',
        options: { async: false, inverse: null, linksMode: true },
      },
      {
        kind: 'hasMany',
        name: 'toolCalls',
        type: 'tool-call',
        options: { async: false, inverse: null, linksMode: true },
      },
    ])
  })

  it('leaves out a relationship to a resource that is not a chat resource', () => {
    const names = schemaFields('session', RESOURCES.session).map(field => field.name)
    expect(names).toContain('turns')
    expect(names).not.toContain('agents')
    expect(names).not.toContain('livery')
  })

  it('names the chat resources', () => {
    expect(CHAT_RESOURCE_TYPES).toEqual(['session', 'turn', 'message', 'tool-call', 'approval'])
  })
})

describe('foremanSchemas', () => {
  it('gives each chat schema to the withDefaults of the host', () => {
    const schemas = foremanSchemas(schema => ({ ...schema, identity: { kind: '@id', name: 'id' } }))
    expect(schemas.map(schema => schema.type)).toEqual([...CHAT_RESOURCE_TYPES])
    expect(schemas[2]?.fields.map(field => field.name)).toEqual([
      'role',
      'parts',
      'createdAt',
      'turn',
    ])
    expect(schemas[2]?.identity).toEqual({ kind: '@id', name: 'id' })
  })
})
