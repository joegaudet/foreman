// The Node-only sample of features/memory.md (ADR 0181): the pgvector store. ember-tsc checks
// its types; nothing runs it. `pool` stands for a `pg.Pool`.
import { HashEmbedder, pgvectorMemoryStore } from '@foreman-ts/memory'
import type { PgQueryable } from '@foreman-ts/memory'

declare const pool: PgQueryable
const embedder = new HashEmbedder()

const postgres = await pgvectorMemoryStore({ client: pool, embedder })
await postgres.add([{ text: 'The user likes green tea.', scope: { user: 'u1' } }])
const hits = await postgres.search('Which tea?', { scope: { user: 'u1' }, limit: 3 })
await postgres.clear({ user: 'u1' })
export { hits }
