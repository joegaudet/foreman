// Milestone M3: each conformance case against the Node server of @foreman-ts/server, in
// process. The requests go to the `fetch` of the server (the Hono app), with no port and no
// network. The setup has the three tokens of the server under test (README.md).
import { describe, expect, it } from 'vitest'
import { createForemanServer } from '../../server/src/index.ts'
import type { Principal } from '../../server/src/index.ts'
import { DEFAULT_TOKENS, casesFor, runCase } from '../src/index.ts'
import type { FetchLike } from '../src/index.ts'

const BASE_URL = 'http://foreman.test'

/** A Node server with the setup of the server under test. */
function serverUnderTest() {
  const principals: Record<string, Principal> = {
    [DEFAULT_TOKENS.valid]: { id: 'conformance' },
    [DEFAULT_TOKENS.limited]: { id: 'conformance-limited' },
  }
  const server = createForemanServer({
    authenticate: token => principals[token] ?? null,
    rateLimits: {
      // The limited user has an empty bucket that gets one token each minute.
      limitsFor: principal =>
        principal.id === 'conformance-limited'
          ? { perUser: { capacity: 0, refillPerSecond: 1 / 60 } }
          : {},
    },
  })
  const fetch: FetchLike = (url, init) => server.fetch(new Request(url, init))
  return { server, fetch }
}

// The cases of `pending.json` that the Node server does not pass yet are left out (ADR 0100).
const cases = casesFor('node')

describe('the Node server', () => {
  it('runs each case of the suite', () => {
    expect(cases.length).toBeGreaterThanOrEqual(13)
  })

  for (const c of cases)
    it(`${c.id}: ${c.title}`, async () => {
      const { fetch } = serverUnderTest()
      expect(await runCase(c, { baseUrl: BASE_URL, fetch })).toEqual({ id: c.id, ok: true })
    })

  it('passes the cases one after the other on one server', async () => {
    const { fetch } = serverUnderTest()
    for (const c of cases)
      expect(await runCase(c, { baseUrl: BASE_URL, fetch })).toEqual({ id: c.id, ok: true })
  })
})
