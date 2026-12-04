import pg from 'pg'
import { afterAll, describe, it } from 'vitest'
import { HashEmbedder, pgvectorMemoryStore } from '../../src/index.ts'
import { memoryStoreContract } from '../../src/contract.ts'

// The pgvector store on a real Postgres server with the pgvector extension. Run it with
// FOREMAN_PG_URL, for example FOREMAN_PG_URL=postgres://postgres:postgres@localhost:5432/postgres
// (the image `pgvector/pgvector:pg17` has the extension). Each case makes its own table with an
// HNSW index, and the test drops the tables at the end.
const url = process.env['FOREMAN_PG_URL']
if (!url) throw new Error('Set FOREMAN_PG_URL to run the live pgvector test.')

const pool = new pg.Pool({ connectionString: url })
const run = `live_memories_${Date.now()}_`
const tables: string[] = []

afterAll(async () => {
  for (const table of tables) await pool.query(`DROP TABLE IF EXISTS ${table}`)
  await pool.end()
})

describe('pgvectorMemoryStore on Postgres (pg)', () => {
  for (const c of memoryStoreContract({
    async create() {
      const table = `${run}${tables.length}`
      tables.push(table)
      return pgvectorMemoryStore({
        client: pool,
        embedder: new HashEmbedder({ dimensions: 64 }),
        table,
      })
    },
  })) {
    it(c.name, c.run)
  }
})
