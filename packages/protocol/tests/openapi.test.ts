import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RESOURCE_TYPES, openapiDocument, resourcePath } from '../src/index.ts'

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
