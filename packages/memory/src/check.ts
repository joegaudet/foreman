// The checks and helpers that each memory store uses, so that each store keeps the contract in
// the same way (ADR 0070).
import type { JsonObject } from '@foreman-ts/protocol'
import { positiveInteger } from './embedder'
import type { Embedder, MemoryHit, MemoryInput, MemoryScope, MemorySearchOptions } from './types'
import { DEFAULT_LIMIT, SCOPE_FIELDS } from './types'

/** A scope with only the fields that have a string value, in a stable order. */
export function cleanScope(scope: MemoryScope | undefined): MemoryScope {
  const clean: MemoryScope = {}
  for (const field of SCOPE_FIELDS) {
    const value = scope?.[field]
    if (typeof value === 'string') clean[field] = value
  }
  return clean
}

/** A scope for `clear`: it must set a field, so that a mistake does not delete each memory. */
export function clearScope(scope: MemoryScope): MemoryScope {
  const clean = cleanScope(scope)
  if (Object.keys(clean).length === 0)
    throw new TypeError('clear needs a scope with a session, a user or an agent.')
  return clean
}

/** True when the memory scope has each value that the search scope sets. */
export function inScope(memory: MemoryScope, search: MemoryScope): boolean {
  return SCOPE_FIELDS.every(field => search[field] === undefined || memory[field] === search[field])
}

export interface CheckedInput {
  id: string | undefined
  text: string
  scope: MemoryScope
  metadata: JsonObject
}

/** Checks a memory to add. A blank text is a TypeError. */
export function checkInput(input: MemoryInput): CheckedInput {
  if (typeof input.text !== 'string' || input.text.trim() === '')
    throw new TypeError('A memory needs a text that is not blank.')
  return {
    id: input.id,
    text: input.text,
    scope: cleanScope(input.scope),
    metadata: input.metadata ?? {},
  }
}

export interface CheckedSearch {
  scope: MemoryScope
  limit: number
  minScore: number | undefined
}

/** Checks the options of a search. A limit that is not a positive whole number is a RangeError. */
export function checkSearch(options: MemorySearchOptions = {}): CheckedSearch {
  return {
    scope: cleanScope(options.scope),
    limit: positiveInteger(options.limit ?? DEFAULT_LIMIT, 'limit'),
    minScore: options.minScore,
  }
}

/** Keeps the hits at or above `minScore`. */
export function aboveMinScore(hits: MemoryHit[], minScore: number | undefined): MemoryHit[] {
  return minScore === undefined ? hits : hits.filter(hit => hit.score >= minScore)
}

/** Embeds texts, and checks the number and the length of the vectors. */
export async function embedAll(
  embedder: Embedder,
  texts: readonly string[],
  signal?: AbortSignal,
): Promise<number[][]> {
  if (texts.length === 0) return []
  const vectors = await embedder.embed(texts, signal ? { signal } : {})
  if (vectors.length !== texts.length)
    throw new Error(`The embedder gave ${vectors.length} vectors for ${texts.length} texts.`)
  for (const vector of vectors)
    if (vector.length !== embedder.dimensions)
      throw new Error(
        `The embedder gave a vector of length ${vector.length}, not ${embedder.dimensions}.`,
      )
  return vectors
}

/** Orders hits: the highest score first, then by id, so that the order is stable. */
export function byScore(a: MemoryHit, b: MemoryHit): number {
  if (a.score !== b.score) return b.score - a.score
  return a.memory.id < b.memory.id ? -1 : a.memory.id > b.memory.id ? 1 : 0
}
