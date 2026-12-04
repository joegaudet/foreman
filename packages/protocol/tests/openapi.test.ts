import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RESOURCES, RESOURCE_TYPES, openapiDocument, resourcePath } from '../src/index.ts'

const doc = openapiDocument()
type Operation = { responses: Record<string, { headers?: Record<string, unknown> }> }
const operations = Object.values(doc.paths).flatMap(item => Object.values(item) as Operation[])

/** Every `$ref` of a value. */
function refs(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(refs)
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, child]) =>
    key === '$ref' && typeof child === 'string' ? [child] : refs(child),
  )
}

describe('the OpenAPI document', () => {
  it('is OpenAPI 3.1 with the JSON:API media type', () => {
    expect(doc.openapi).toBe('3.1.0')
    expect(doc.info.title).toBe('Foreman')
    expect(JSON.stringify(doc)).toContain('application/vnd.api+json')
  })

  it('has the collection and the item path of each resource, and the version path', () => {
    expect(RESOURCE_TYPES).toContain('attachment')
    expect(Object.keys(doc.paths['/foreman/version'] ?? {})).toEqual(['get'])
    for (const type of RESOURCE_TYPES) {
      expect(Object.keys(doc.paths[resourcePath(type)] ?? {})).toEqual(['get', 'post'])
      expect(Object.keys(doc.paths[`${resourcePath(type)}/{id}`] ?? {})).toEqual([
        'get',
        'patch',
        'delete',
      ])
    }
  })

  it('has the routes that are not a resource: stop, whoami and the content of an attachment', () => {
    expect(Object.keys(doc.paths['/foreman/turns/{id}/stop'] ?? {})).toEqual(['post'])
    expect(Object.keys(doc.paths['/foreman/whoami'] ?? {})).toEqual(['get'])
    expect(Object.keys(doc.paths['/foreman/attachments/{id}/content'] ?? {})).toEqual([
      'get',
      'post',
    ])
    const stop = doc.paths['/foreman/turns/{id}/stop']?.['post'] as Operation
    expect(Object.keys(stop.responses)).toEqual(expect.arrayContaining(['200', '404']))
    const upload = doc.paths['/foreman/attachments/{id}/content']?.['post'] as Operation
    expect(Object.keys(upload.responses)).toEqual(
      expect.arrayContaining(['200', '404', '409', '422']),
    )
  })

  it('has the related path of each relationship, and a related link in each relationship', () => {
    for (const type of RESOURCE_TYPES)
      for (const name of Object.keys(RESOURCES[type].relationships)) {
        const operation = doc.paths[`${resourcePath(type)}/{id}/${name}`]?.['get'] as Operation
        expect(Object.keys(operation?.responses ?? {}), `${type} ${name}`).toEqual(
          expect.arrayContaining(['200', '404']),
        )
      }
    const turn = doc.components.schemas['TurnRelationships'] as {
      properties: Record<string, { properties: Record<string, unknown> }>
    }
    expect(turn.properties['session']?.properties['links']).toEqual({
      type: 'object',
      properties: { related: { type: 'string' } },
    })
  })

  it('gives POST /foreman/turns the 409 of a busy session and the 429 of a spent budget', () => {
    const create = doc.paths['/foreman/turns']?.['post'] as {
      responses: Record<string, { description: string }>
    }
    expect(create.responses['409']?.description).toContain('session-busy')
    expect(create.responses['429']?.description).toContain('budget')
  })

  it('leaves the optional attributes out of the required list', () => {
    const session = doc.components.schemas['SessionAttributes'] as { required: string[] }
    expect(session.required).toEqual(['title', 'mode', 'state', 'createdAt', 'updatedAt'])
    const turn = doc.components.schemas['TurnAttributes'] as { required: string[] }
    expect(turn.required).not.toContain('startedAt')
    const attachment = doc.components.schemas['AttachmentAttributes'] as { required: string[] }
    expect(attachment.required).toEqual(['name', 'mediaType', 'size', 'url', 'createdAt'])
  })

  it('has the message parts tool-result and thinking', () => {
    const part = doc.components.schemas['MessagePart'] as {
      oneOf: { properties: { type: { const: string } } }[]
    }
    expect(part.oneOf.map(item => item.properties.type.const)).toEqual([
      'text',
      'ui',
      'tool-call',
      'file',
      'tool-result',
      'thinking',
    ])
  })

  it('gives each operation the error answers, and 429 has Retry-After', () => {
    for (const operation of operations) {
      expect(Object.keys(operation.responses)).toEqual(
        expect.arrayContaining(['400', '401', '403', '429']),
      )
      expect(operation.responses['429']?.headers).toHaveProperty('Retry-After')
    }
  })

  it('resolves each $ref', () => {
    const components: Record<string, Record<string, unknown>> = doc.components
    for (const ref of refs(doc)) {
      const [, section = '', name = ''] = /^#\/components\/(\w+)\/(.+)$/.exec(ref) ?? []
      expect(components[section], ref).toHaveProperty(name)
    }
  })

  it('is the same as json/openapi.json (run `pnpm --filter @foreman-ts/protocol json`)', () => {
    const file = new URL('../json/openapi.json', import.meta.url)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(JSON.parse(JSON.stringify(doc)))
  })
})
