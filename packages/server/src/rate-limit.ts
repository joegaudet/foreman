// Rate limits (ADR 0009): token buckets per user and per API key, with a stricter bucket for
// registry writes. A refused request gets 429 with `Retry-After`. The store is pluggable: the
// memory store is here, and a Redis or Postgres store implements the same interface.
import type { Principal } from './auth'

/** A token bucket: it holds up to `capacity` tokens and gets `refillPerSecond` tokens back. */
export interface RateRule {
  capacity: number
  refillPerSecond: number
}

export interface TakeResult {
  ok: boolean
  /** The whole tokens left in the bucket. */
  remaining: number
  /** The time until the bucket has one token, in ms. 0 when `ok`. */
  retryAfterMs: number
}

/** Where the buckets stay. `take` must be atomic for one key. */
export interface RateLimitStore {
  /** Takes one token from the bucket `key` at the time `now` (ms), when it has one. */
  take(key: string, rule: RateRule, now: number): Promise<TakeResult>
}

interface Bucket {
  tokens: number
  at: number
}

/** The buckets in memory, for one process. */
export class MemoryRateLimitStore implements RateLimitStore {
  readonly #buckets = new Map<string, Bucket>()

  async take(key: string, rule: RateRule, now: number): Promise<TakeResult> {
    const bucket = this.#buckets.get(key) ?? { tokens: rule.capacity, at: now }
    const elapsed = Math.max(0, now - bucket.at) / 1000
    const tokens = Math.min(rule.capacity, bucket.tokens + elapsed * rule.refillPerSecond)
    if (tokens >= 1) {
      this.#buckets.set(key, { tokens: tokens - 1, at: now })
      return { ok: true, remaining: Math.floor(tokens - 1), retryAfterMs: 0 }
    }
    this.#buckets.set(key, { tokens, at: now })
    const retryAfterMs =
      rule.refillPerSecond > 0 ? Math.ceil(((1 - tokens) / rule.refillPerSecond) * 1000) : Infinity
    return { ok: false, remaining: 0, retryAfterMs }
  }
}

/** The kinds of request: each request, and a write to the registry (a stricter bucket). */
export type RateScope = 'request' | 'registry-write'

export interface RateLimits {
  perUser: RateRule
  perApiKey: RateRule
  registryWrites: RateRule
}

export const DEFAULT_RATE_LIMITS: RateLimits = Object.freeze({
  perUser: { capacity: 120, refillPerSecond: 2 },
  perApiKey: { capacity: 600, refillPerSecond: 10 },
  registryWrites: { capacity: 20, refillPerSecond: 0.2 },
})

export interface RateLimiterOptions extends Partial<RateLimits> {
  store?: RateLimitStore
  /** The time in ms. Default: `Date.now`. */
  clock?: () => number
  /** Other limits for one principal, as the limits of a plan. */
  limitsFor?(principal: Principal): Partial<RateLimits>
}

export type RateDecision = { ok: true } | { ok: false; retryAfter: number }

/** The longest wait that `Retry-After` gives, in seconds: one day. */
const MAX_RETRY_AFTER = 86_400

export class RateLimiter {
  readonly #store: RateLimitStore
  readonly #clock: () => number
  readonly #limits: RateLimits
  readonly #limitsFor: (principal: Principal) => Partial<RateLimits>

  constructor(options: RateLimiterOptions = {}) {
    this.#store = options.store ?? new MemoryRateLimitStore()
    this.#clock = options.clock ?? (() => Date.now())
    this.#limits = {
      perUser: options.perUser ?? DEFAULT_RATE_LIMITS.perUser,
      perApiKey: options.perApiKey ?? DEFAULT_RATE_LIMITS.perApiKey,
      registryWrites: options.registryWrites ?? DEFAULT_RATE_LIMITS.registryWrites,
    }
    this.#limitsFor = options.limitsFor ?? (() => ({}))
  }

  /**
   * Takes a token from each bucket of the request: the user, the API key (when the principal
   * has one) and, for a registry write, the registry bucket of the user. `retryAfter` is in
   * whole seconds.
   */
  async check(principal: Principal, scope: RateScope): Promise<RateDecision> {
    const limits = { ...this.#limits, ...this.#limitsFor(principal) }
    const now = this.#clock()
    const buckets: [string, RateRule][] = [[`user:${principal.id}`, limits.perUser]]
    if (principal.apiKey !== undefined) buckets.push([`key:${principal.apiKey}`, limits.perApiKey])
    if (scope === 'registry-write')
      buckets.push([`registry:${principal.id}`, limits.registryWrites])
    for (const [key, rule] of buckets) {
      const result = await this.#store.take(key, rule, now)
      if (!result.ok)
        return {
          ok: false,
          retryAfter: Math.min(MAX_RETRY_AFTER, Math.max(1, Math.ceil(result.retryAfterMs / 1000))),
        }
    }
    return { ok: true }
  }
}
