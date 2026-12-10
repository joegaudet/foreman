// The matcher fixture: the TypeScript, Ruby and Python matchers give the same result for each
// row.
import { describe, expect, it } from 'vitest'
import { match } from '../src/index.ts'
import type { Captures } from '../src/index.ts'

import { loadFixture } from '../src/index.ts'

interface MatcherFixture {
  cases: {
    name: string
    expected: unknown
    actual: unknown
    captures?: Captures
    match: boolean
    path?: string
    captured?: Captures
  }[]
}

const fixture = loadFixture('matcher') as MatcherFixture

describe('the matcher fixture', () => {
  for (const row of fixture.cases)
    it(row.name, () => {
      const result = match(row.expected, row.actual, row.captures ?? {})
      expect(result.ok).toBe(row.match)
      if (!result.ok) expect(result.path).toBe(row.path ?? '')
      if (result.ok && row.captured) expect(result.captures).toEqual(row.captured)
    })
})
