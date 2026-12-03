// The event fixtures: each language checks its parseEvent against them. The TypeScript
// parseEvent of @foreman-ts/protocol must accept each valid event as it is, and refuse each
// invalid one at its path.
import { describe, expect, it } from 'vitest'
import { parseEvent } from '@foreman-ts/protocol'
import { loadFixture } from '../src/index.ts'

interface EventsFixture {
  valid: { name: string; event: unknown }[]
  invalid: { name: string; input: unknown; path: string }[]
}

const fixture = loadFixture('events') as EventsFixture

describe('the event fixtures', () => {
  it('have valid and invalid events', () => {
    expect(fixture.valid.length).toBeGreaterThanOrEqual(8)
    expect(fixture.invalid.length).toBeGreaterThanOrEqual(8)
  })

  for (const { name, event } of fixture.valid)
    it(`accepts ${name}`, () => {
      expect(parseEvent(event)).toEqual({ ok: true, event })
    })

  for (const { name, input, path } of fixture.invalid)
    it(`refuses ${name}`, () => {
      const result = parseEvent(input)
      expect(result.ok, name).toBe(false)
      expect(result.ok ? undefined : result.error.path).toBe(path)
    })
})
