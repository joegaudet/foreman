// A memory store in memory (ADR 0070). It keeps each vector in a map and compares the query with
// each one. Use it in tests, in the browser and for a small number of memories.
import {
  aboveMinScore,
  byScore,
  checkInput,
  checkSearch,
  clearScope,
  embedAll,
  inScope,
} from './check'
import { cosineSimilarity } from './embedder'
import type {
  Embedder,
  MemoryHit,
  MemoryInput,
  MemoryRecord,
  MemoryScope,
  MemorySearchOptions,
  MemoryStore,
} from './types'

export interface InMemoryMemoryStoreOptions {
  embedder: Embedder
  /** The time of a new memory. Default: the system clock. */
  clock?: () => Date
  /** Makes the id of a memory with no id. Default: a random UUID. */
  ids?: () => string
}

interface Entry {
  memory: MemoryRecord
  vector: number[]
}

const copy = (memory: MemoryRecord): MemoryRecord => structuredClone(memory)

export class InMemoryMemoryStore implements MemoryStore {
  #entries = new Map<string, Entry>()
  #embedder: Embedder
  #clock: () => Date
  #ids: () => string

  constructor(options: InMemoryMemoryStoreOptions) {
    this.#embedder = options.embedder
    this.#clock = options.clock ?? (() => new Date())
    this.#ids = options.ids ?? (() => crypto.randomUUID())
  }

  async add(
    memories: readonly MemoryInput[],
    options: { signal?: AbortSignal } = {},
  ): Promise<MemoryRecord[]> {
    const inputs = memories.map(checkInput)
    const vectors = await embedAll(
      this.#embedder,
      inputs.map(input => input.text),
      options.signal,
    )
    const createdAt = this.#clock().toISOString()
    return inputs.map((input, index) => {
      const memory: MemoryRecord = {
        id: input.id ?? this.#ids(),
        text: input.text,
        scope: input.scope,
        metadata: structuredClone(input.metadata),
        createdAt,
      }
      this.#entries.set(memory.id, { memory, vector: vectors[index] })
      return copy(memory)
    })
  }

  async search(query: string, options: MemorySearchOptions = {}): Promise<MemoryHit[]> {
    const { scope, limit, minScore } = checkSearch(options)
    if (query.trim() === '' || this.#entries.size === 0) return []
    const [vector] = await embedAll(this.#embedder, [query], options.signal)
    const hits: MemoryHit[] = []
    for (const entry of this.#entries.values())
      if (inScope(entry.memory.scope, scope))
        hits.push({ memory: entry.memory, score: cosineSimilarity(vector, entry.vector) })
    return aboveMinScore(hits.sort(byScore).slice(0, limit), minScore).map(hit => ({
      memory: copy(hit.memory),
      score: hit.score,
    }))
  }

  async delete(id: string): Promise<boolean> {
    return this.#entries.delete(id)
  }

  async clear(scope: MemoryScope): Promise<number> {
    const clean = clearScope(scope)
    let count = 0
    for (const [id, entry] of this.#entries)
      if (inScope(entry.memory.scope, clean)) {
        this.#entries.delete(id)
        count++
      }
    return count
  }
}
