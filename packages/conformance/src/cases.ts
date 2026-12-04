// The cases and the fixtures of the suite, and the structural check of a case. The Ruby and
// Python runners do the same check.
import { readFileSync, readdirSync } from 'node:fs'
import { AUTHS, METHODS, PARTS, SERVERS } from './types'
import type { ConformanceCase, Server } from './types'

/** The folder of the case files. */
export const CASES_DIR = new URL('../cases/', import.meta.url)

/** The cases that each server does not pass yet (ADR 0100). */
export const PENDING_FILE = new URL('../pending.json', import.meta.url)

/** The folder of the fixtures that every language checks: events and the matcher. */
export const FIXTURES_DIR = new URL('../fixtures/', import.meta.url)

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** True when `value` is one of the strings of `list`. */
const isOneOf = (list: readonly string[], value: unknown) =>
  typeof value === 'string' && list.includes(value)

function checkStrings(value: unknown, path: string, problems: string[]) {
  if (value === undefined) return
  if (!isObject(value)) {
    problems.push(`${path} must be an object`)
    return
  }
  for (const [key, item] of Object.entries(value))
    if (typeof item !== 'string') problems.push(`${path}.${key} must be a string`)
}

function checkStep(step: unknown, path: string, problems: string[]) {
  if (!isObject(step)) {
    problems.push(`${path} must be an object`)
    return
  }
  const { request, expect } = step
  if (!isObject(request)) problems.push(`${path}.request must be an object`)
  else {
    if (!isOneOf(METHODS, request['method']))
      problems.push(`${path}.request.method must be one of ${METHODS.join(', ')}`)
    if (typeof request['path'] !== 'string' || !request['path'].startsWith('/'))
      problems.push(`${path}.request.path must start with /`)
    if (request['auth'] !== undefined && !isOneOf(AUTHS, request['auth']))
      problems.push(`${path}.request.auth must be one of ${AUTHS.join(', ')}`)
    checkStrings(request['headers'], `${path}.request.headers`, problems)
  }
  if (step['poll'] !== undefined && typeof step['poll'] !== 'boolean')
    problems.push(`${path}.poll must be a boolean`)
  if (!isObject(expect)) problems.push(`${path}.expect must be an object`)
  else {
    const status = expect['status']
    if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599)
      problems.push(`${path}.expect.status must be an HTTP status`)
    checkStrings(expect['headers'], `${path}.expect.headers`, problems)
  }
}

/** The problems of a case, as text. An empty list for a good case. */
export function checkCase(value: unknown): string[] {
  if (!isObject(value)) return ['the case must be an object']
  const problems: string[] = []
  if (typeof value['id'] !== 'string' || !ID.test(value['id']))
    problems.push('id must be a lower-case name')
  if (typeof value['title'] !== 'string') problems.push('title must be a string')
  const covers = value['covers']
  if (!Array.isArray(covers) || covers.length === 0)
    problems.push('covers must be a list of protocol parts')
  else
    covers.forEach((part, index) => {
      if (!isOneOf(PARTS, part))
        problems.push(`covers[${index}] must be one of ${PARTS.join(', ')}`)
    })
  const steps = value['steps']
  if (!Array.isArray(steps) || steps.length === 0)
    problems.push('steps must be a list of one or more steps')
  else steps.forEach((step, index) => checkStep(step, `steps[${index}]`, problems))
  return problems
}

/** Each case of `dir` (the cases of the suite by default), sorted by id. */
export function loadAllCases(dir: URL = CASES_DIR): ConformanceCase[] {
  const cases = readdirSync(dir)
    .filter(file => file.endsWith('.json'))
    .map(file => {
      const value = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as unknown
      const problems = checkCase(value)
      if (problems.length > 0) throw new Error(`conformance: ${file}: ${problems.join('; ')}`)
      return value as ConformanceCase
    })
  return cases.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** The ids of the cases that each server does not pass yet (`pending.json`, ADR 0100). */
export function loadPending(): Record<Server, string[]> {
  const value = JSON.parse(readFileSync(PENDING_FILE, 'utf8')) as Partial<Record<Server, string[]>>
  return Object.fromEntries(SERVERS.map(server => [server, value[server] ?? []])) as Record<
    Server,
    string[]
  >
}

/** The cases of `dir` that `server` passes: each case that is not in its pending list. */
export function casesFor(server: Server, dir: URL = CASES_DIR): ConformanceCase[] {
  const pending = loadPending()[server]
  return loadAllCases(dir).filter(c => !pending.includes(c.id))
}

/** The cases of `dir` that no server has in its pending list. */
export function loadCases(dir: URL = CASES_DIR): ConformanceCase[] {
  const pending = new Set(Object.values(loadPending()).flat())
  return loadAllCases(dir).filter(c => !pending.has(c.id))
}

/**
 * A fixture of `fixtures/`: `events`, `matcher`, or `events-next` (the events that the Ruby and
 * Python readers do not know yet, ADR 0100).
 */
export function loadFixture(name: 'events' | 'events-next' | 'matcher'): unknown {
  return JSON.parse(readFileSync(new URL(`${name}.json`, FIXTURES_DIR), 'utf8')) as unknown
}
