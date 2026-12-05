import { describe, expect, it } from 'vitest'
import { MemoryRateLimitStore, RateLimiter } from '../src/index.ts'

function setup(options: Partial<ConstructorParameters<typeof RateLimiter>[0]> = {}) {
  let now = 0
  const limiter = new RateLimiter({
    clock: () => now,
    perUser: { capacity: 3, refillPerSecond: 1 },
    perApiKey: { capacity: 5, refillPerSecond: 1 },
    registryWrites: { capacity: 1, refillPerSecond: 0.1 },
    ...options,
  })
  return { limiter, tick: (ms: number) => (now += ms) }
}

describe('MemoryRateLimitStore', () => {
  it('is a token bucket: it gives tokens up to the capacity, then refills them', async () => {
    const store = new MemoryRateLimitStore()
    const rule = { capacity: 2, refillPerSecond: 0.5 }
    expect((await store.take('k', rule, 0)).ok).toBe(true)
    expect((await store.take('k', rule, 0)).ok).toBe(true)
    const refused = await store.take('k', rule, 0)
    expect(refused).toEqual({ ok: false, remaining: 0, retryAfterMs: 2000 })
    expect((await store.take('k', rule, 1999)).ok).toBe(false)
    expect((await store.take('k', rule, 4000)).ok).toBe(true)
  })

  it('never holds more tokens than the capacity', async () => {
    const store = new MemoryRateLimitStore()
    const rule = { capacity: 1, refillPerSecond: 10 }
    await store.take('k', rule, 0)
    expect((await store.take('k', rule, 60_000)).remaining).toBe(0)
  })

  it('refuses each request when the capacity is 0', async () => {
    const store = new MemoryRateLimitStore()
    const refused = await store.take('k', { capacity: 0, refillPerSecond: 1 }, 0)
    expect(refused.ok).toBe(false)
    expect(refused.retryAfterMs).toBe(1000)
  })
})

describe('RateLimiter', () => {
  it('limits each user', async () => {
    const { limiter } = setup()
    for (let i = 0; i < 3; i++) expect((await limiter.check({ id: 'u1' }, 'request')).ok).toBe(true)
    expect(await limiter.check({ id: 'u1' }, 'request')).toEqual({ ok: false, retryAfter: 1 })
    expect((await limiter.check({ id: 'u2' }, 'request')).ok).toBe(true)
  })

  it('limits each API key, for all the users of the key', async () => {
    const { limiter } = setup()
    for (const id of ['a', 'b', 'c', 'd', 'e'])
      expect((await limiter.check({ id, apiKey: 'k1' }, 'request')).ok).toBe(true)
    expect((await limiter.check({ id: 'f', apiKey: 'k1' }, 'request')).ok).toBe(false)
  })

  it('has a stricter limit on registry writes', async () => {
    const { limiter, tick } = setup()
    expect((await limiter.check({ id: 'u1' }, 'registry-write')).ok).toBe(true)
    expect(await limiter.check({ id: 'u1' }, 'registry-write')).toEqual({
      ok: false,
      retryAfter: 10,
    })
    tick(10_000)
    expect((await limiter.check({ id: 'u1' }, 'registry-write')).ok).toBe(true)
  })

  it('takes the limits of a principal from the host hook', async () => {
    const { limiter } = setup({
      limitsFor: principal =>
        principal.id === 'blocked' ? { perUser: { capacity: 0, refillPerSecond: 1 / 60 } } : {},
    })
    expect(await limiter.check({ id: 'blocked' }, 'request')).toEqual({
      ok: false,
      retryAfter: 60,
    })
  })
})
