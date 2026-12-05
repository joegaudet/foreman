// The memory store contract (ADR 0070). A memory is a short text with a scope and metadata. A
// store finds the memories that are most similar to a query text. A store on vectors embeds the
// texts with an `Embedder`; a store on a search service (Scribe) lets the service do it.
import type { JsonObject } from '@foreman-ts/protocol'

/**
 * Who a memory is for. A search with a scope finds only the memories with the same value in
 * each field that the scope sets. A field that the scope does not set matches each value.
 */
export interface MemoryScope {
  session?: string
  user?: string
  agent?: string
}

/** The fields of a scope, in a stable order. */
export const SCOPE_FIELDS = ['session', 'user', 'agent'] as const
export type ScopeField = (typeof SCOPE_FIELDS)[number]

/** A memory to add. A memory with the id of an existing memory replaces it. */
export interface MemoryInput {
  id?: string
  text: string
  scope?: MemoryScope
  metadata?: JsonObject
}

/** A memory in a store. */
export interface MemoryRecord {
  id: string
  text: string
  scope: MemoryScope
  metadata: JsonObject
  /** An ISO 8601 time. */
  createdAt: string
}

/** A memory that a search found, with its score. A higher score is more similar. */
export interface MemoryHit {
  memory: MemoryRecord
  score: number
}

export interface MemorySearchOptions {
  scope?: MemoryScope
  /** The maximum number of hits. Default `DEFAULT_LIMIT`. */
  limit?: number
  /** Only the hits with this score or a higher score. */
  minScore?: number
  signal?: AbortSignal
}

/** The default maximum number of hits of a search. */
export const DEFAULT_LIMIT = 5

export interface MemoryStore {
  /** Adds the memories, and gives them in the same order. */
  add(memories: readonly MemoryInput[], options?: { signal?: AbortSignal }): Promise<MemoryRecord[]>
  /** The memories most similar to the query, the highest score first. */
  search(query: string, options?: MemorySearchOptions): Promise<MemoryHit[]>
  /** Deletes one memory. False when the store does not have it. */
  delete(id: string): Promise<boolean>
  /** Deletes each memory of the scope, and gives the number. The scope must set a field. */
  clear(scope: MemoryScope): Promise<number>
}

/** Turns texts into vectors. The same text gives the same vector. */
export interface Embedder {
  /** The length of each vector. */
  readonly dimensions: number
  embed(texts: readonly string[], options?: { signal?: AbortSignal }): Promise<number[][]>
}
