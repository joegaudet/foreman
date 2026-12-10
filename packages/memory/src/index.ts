// The retrieval memory of Foreman (Decision 26, ADR 0070): the memory store contract, a store
// in memory, a store on pgvector, and the parts that join a store to the agent loop. The Scribe
// adapter is the subpath `@foreman-ts/memory/scribe`, and the contract suite is
// `@foreman-ts/memory/contract`.
export { DEFAULT_LIMIT, SCOPE_FIELDS } from './types'
export type {
  Embedder,
  MemoryHit,
  MemoryInput,
  MemoryRecord,
  MemoryScope,
  MemorySearchOptions,
  MemoryStore,
  ScopeField,
} from './types'
export { HashEmbedder, cosineSimilarity, providerEmbedder, words } from './embedder'
export type { HashEmbedderOptions, ProviderEmbedderOptions } from './embedder'
export { InMemoryMemoryStore } from './memory-store'
export type { InMemoryMemoryStoreOptions } from './memory-store'
export { PgvectorMemoryStore, memoryTableSql, pgvectorMemoryStore } from './pgvector'
export type { MemoryTableOptions, PgQueryable, PgvectorMemoryStoreOptions } from './pgvector'
export {
  MEMORY_NOTE,
  memorySection,
  messageText,
  recallTool,
  rememberMessages,
  rememberTool,
  withMemory,
  withRecalledMemories,
} from './agent'
export type {
  RecallToolOptions,
  RememberOptions,
  RememberToolOptions,
  WithMemoryOptions,
} from './agent'
