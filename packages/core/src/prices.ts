// The price table (ADR 0066): the list prices of known models, in US dollars for one million
// tokens. The turn runner uses it when the config of a LoopAgent has no `price`. A host with
// other prices (a proxy, a contract price, another provider) gives its own table or `price`.
import type { ModelPrice } from './budget'

/** Model prices by model id. */
export type PriceTable = Readonly<Record<string, ModelPrice>>

/**
 * The list prices of the Anthropic first-party API, as known on 2026-12-04. A cache write is
 * the price of the 5-minute cache. Claude Haiku 5.5 has the price of a prompt of 100K tokens or
 * less. Other providers have no entry: give their prices in your own table. Check the prices of
 * the provider before you bill a user with them.
 */
export const MODEL_PRICES: PriceTable = {
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
  'claude-fable-5-1': { input: 10, output: 50, cacheRead: 0.25, cacheWrite: 12.5 },
  'claude-fable-5': { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  'claude-opus-4-7': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  'claude-opus-4-6': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  'claude-sonnet-4-6': { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  'claude-haiku-4-5': { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
}

/** True when `key` is a full part of `model`: no letter or digit touches it. */
function containsPart(model: string, key: string): boolean {
  for (let at = model.indexOf(key); at !== -1; at = model.indexOf(key, at + 1)) {
    const before = model[at - 1]
    const after = model.slice(at + key.length)
    const startOk = before === undefined || !/[a-z0-9]/i.test(before)
    const endOk = after === '' || !/^[a-z0-9]|^-\d(?!\d{3})/i.test(after)
    if (startOk && endOk) return true
  }
  return false
}

/**
 * The price of a model: the entry of its id, or else of the longest id of the table that is a
 * part of it (`anthropic.claude-opus-5-5`, `claude-sonnet-4-6-20260101`). Null when no entry
 * matches.
 */
export function priceOf(model: string, table: PriceTable = MODEL_PRICES): ModelPrice | null {
  const exact = table[model]
  if (exact !== undefined) return exact
  let best: string | null = null
  for (const key of Object.keys(table))
    if (containsPart(model, key) && (best === null || key.length > best.length)) best = key
  return best === null ? null : (table[best] ?? null)
}
