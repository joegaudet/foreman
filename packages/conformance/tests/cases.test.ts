import { describe, expect, it } from 'vitest'
import { checkCase, loadCases, loadFixture } from '../src/index.ts'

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

describe('the cases', () => {
  it('loads each case of cases/, sorted by id, with no problem', () => {
    const cases = loadCases()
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

  it('loads the language-neutral fixtures', () => {
    const events = loadFixture('events')
    expect(events).toHaveProperty('valid')
    expect(events).toHaveProperty('invalid')
    expect(loadFixture('matcher')).toHaveProperty('cases')
  })
})
