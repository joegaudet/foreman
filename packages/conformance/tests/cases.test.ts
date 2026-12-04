import { describe, expect, it } from 'vitest'
import {
  SERVERS,
  casesFor,
  checkCase,
  loadAllCases,
  loadCases,
  loadFixture,
  loadPending,
} from '../src/index.ts'
import type { ConformanceCase } from '../src/index.ts'

const good = {
  id: 'version',
  title: 'The server gives its versions',
  covers: ['version'],
  steps: [
    {
      request: { method: 'GET', path: '/foreman/version', auth: 'none' },
      expect: { status: 200, body: { versions: [1] } },
    },
  ],
}

/** The name of each registry resource that a case makes: agents, tools, providers and skills. */
function registryNames(c: ConformanceCase): string[] {
  return c.steps.flatMap(step => {
    const { method, path, body } = step.request
    if (method !== 'POST' || !/^\/foreman\/(agents|tools|providers|skills)$/.test(path)) return []
    const name = (body as { data?: { attributes?: { name?: unknown } } } | undefined)?.data
      ?.attributes?.name
    return typeof name === 'string' ? [name] : []
  })
}

describe('the cases', () => {
  it('give each agent, tool, provider and skill its own name, so all cases run on one server', () => {
    const names = loadAllCases().flatMap(registryNames)
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([])
  })

  it('loads each case of cases/, sorted by id, with no problem', () => {
    const cases = loadAllCases()
    expect(cases.length).toBeGreaterThanOrEqual(10)
    expect(cases.map(c => c.id)).toEqual([...cases.map(c => c.id)].sort())
    for (const c of cases) expect(checkCase(c), c.id).toEqual([])
  })

  it('accepts a good case', () => {
    expect(checkCase(good)).toEqual([])
  })

  it('finds each problem of a bad case', () => {
    expect(checkCase({})).toEqual([
      'id must be a lower-case name',
      'title must be a string',
      'covers must be a list of protocol parts',
      'steps must be a list of one or more steps',
    ])
    const bad = {
      ...good,
      covers: ['magic'],
      steps: [
        {
          request: { method: 'FETCH', path: 'foreman', auth: 'maybe', headers: { a: 1 } },
          expect: { status: 99 },
        },
      ],
    }
    expect(checkCase(bad)).toEqual([
      'covers[0] must be one of version, auth, errors, rate-limits, resources',
      'steps[0].request.method must be one of GET, POST, PATCH, DELETE',
      'steps[0].request.path must start with /',
      'steps[0].request.auth must be one of valid, none, invalid, limited',
      'steps[0].request.headers.a must be a string',
      'steps[0].expect.status must be an HTTP status',
    ])
  })

  it('accepts a poll step, and refuses a poll that is not a boolean', () => {
    const step = good.steps[0]
    expect(checkCase({ ...good, steps: [{ ...step, poll: true }] })).toEqual([])
    expect(checkCase({ ...good, steps: [{ ...step, poll: 'yes' }] })).toEqual([
      'steps[0].poll must be a boolean',
    ])
  })

  it('loads the language-neutral fixtures', () => {
    const events = loadFixture('events')
    expect(events).toHaveProperty('valid')
    expect(events).toHaveProperty('invalid')
    expect(loadFixture('matcher')).toHaveProperty('cases')
    expect(loadFixture('events-next')).toHaveProperty('valid')
  })
})

describe('the pending list', () => {
  const all = loadAllCases().map(c => c.id)
  const pending = loadPending()

  it('has a list for each server, with ids of cases that exist', () => {
    expect(Object.keys(pending).sort()).toEqual([...SERVERS].sort())
    for (const server of SERVERS)
      for (const id of pending[server]) expect(all, `${server}: ${id}`).toContain(id)
  })

  it('leaves out the cases that a server has pending', () => {
    for (const server of SERVERS)
      expect(casesFor(server).map(c => c.id)).toEqual(
        all.filter(id => !pending[server].includes(id)),
      )
  })

  it('gives with loadCases only the cases that no server has pending', () => {
    const waiting = new Set(SERVERS.flatMap(server => pending[server]))
    expect(loadCases().map(c => c.id)).toEqual(all.filter(id => !waiting.has(id)))
  })
})
