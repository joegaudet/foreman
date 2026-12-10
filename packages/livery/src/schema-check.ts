// A small check of a value against a JSON Schema. It knows only the keywords that the livery
// schema uses (SCHEMA_KEYWORDS). A unit test fails when the schema uses another keyword. The
// browser runs this check, so it does not use Ajv: Ajv compiles code with `new Function`, and a
// strict Content Security Policy refuses that. A unit test checks that Ajv gives the same
// answers (ADR 0145).
import type { JsonSchema } from '@foreman-ts/protocol'

/** One problem of a value: a JSON pointer to it, and what is wrong with it. */
export interface Issue {
  path: string
  message: string
}

/** The keywords that `checkSchema` knows. The annotations have no effect. */
export const SCHEMA_KEYWORDS: readonly string[] = [
  // annotations
  '$schema',
  '$id',
  'title',
  'description',
  // checks
  'type',
  'required',
  'properties',
  'additionalProperties',
  'items',
  'enum',
  'minLength',
  'format',
]

type Node = Readonly<Record<string, unknown>>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const escape = (key: string) => key.replaceAll('~', '~0').replaceAll('/', '~1')

function typeOf(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'number' && Number.isInteger(value)) return 'integer'
  return typeof value
}

function hasType(value: unknown, type: string): boolean {
  const actual = typeOf(value)
  return actual === type || (type === 'number' && actual === 'integer')
}

const FORMATS: Record<string, { test: (value: string) => boolean; message: string }> = {
  'uri-reference': { test: value => !/\s/.test(value), message: 'must be a URI reference' },
}

function check(schema: Node, value: unknown, path: string, issues: Issue[]): void {
  const type = schema['type']
  if (typeof type === 'string' && !hasType(value, type)) {
    issues.push({
      path,
      message: `must be ${/^[aeiou]/.test(type) ? 'an' : 'a'} ${type}`,
    })
    return
  }
  const allowed = schema['enum']
  if (Array.isArray(allowed) && !allowed.includes(value)) {
    issues.push({ path, message: `must be one of: ${allowed.join(', ')}` })
    return
  }
  if (typeof value === 'string') {
    const min = schema['minLength']
    if (typeof min === 'number' && value.length < min) {
      issues.push({ path, message: `must have at least ${min} character${min === 1 ? '' : 's'}` })
    }
    const format = FORMATS[String(schema['format'])]
    if (format !== undefined && !format.test(value)) issues.push({ path, message: format.message })
  }
  if (Array.isArray(value) && isRecord(schema['items'])) {
    const items = schema['items']
    value.forEach((item, index) => check(items, item, `${path}/${index}`, issues))
  }
  if (isRecord(value)) checkObject(schema, value, path, issues)
}

function checkObject(schema: Node, value: Record<string, unknown>, path: string, issues: Issue[]) {
  const properties = isRecord(schema['properties']) ? schema['properties'] : {}
  const required = Array.isArray(schema['required']) ? (schema['required'] as string[]) : []
  for (const key of required) {
    if (!(key in value)) issues.push({ path: `${path}/${escape(key)}`, message: 'is required' })
  }
  const extra = schema['additionalProperties']
  for (const key of Object.keys(value)) {
    if (key in properties) continue
    if (extra === false) {
      issues.push({ path: `${path}/${escape(key)}`, message: 'is not a known field' })
    } else if (isRecord(extra)) {
      check(extra, value[key], `${path}/${escape(key)}`, issues)
    }
  }
  for (const [key, child] of Object.entries(properties)) {
    if (key in value && isRecord(child)) check(child, value[key], `${path}/${escape(key)}`, issues)
  }
}

/** The problems of `value` against `schema`, in a stable order. An empty list: no problem. */
export function checkSchema(schema: JsonSchema, value: unknown): Issue[] {
  const issues: Issue[] = []
  check(schema, value, '', issues)
  return issues
}
