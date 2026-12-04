import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { skillStoreContract } from '@foreman-ts/skills/contract'
import { pgClient, sqlSkillStore } from '../src/index.ts'
import type { PgPool } from '../src/index.ts'

// The pg adapter with a fake pool on PGlite, so that the gate needs no Postgres server. The
// live test (tests/live) runs the same adapter on a real server.
let db: PGlite
let count = 0
const log: string[] = []
beforeAll(async () => {
  db = await PGlite.create()
})
afterAll(async () => {
  await db.close()
})

const pool: PgPool = {
  async query(sql, params) {
    log.push(`pool: ${sql}`)
    return db.query(sql, params)
  },
  async connect() {
    return {
      async query(sql, params) {
        log.push(`client: ${sql}`)
        return db.query(sql, params)
      },
      release() {
        log.push('release')
      },
    }
  },
}

describe('sqlSkillStore with the pg adapter', () => {
  for (const c of skillStoreContract({
    writable: true,
    versions: true,
    async create(seed) {
      const store = await sqlSkillStore({ client: pgClient(pool), prefix: `p${++count}_` })
      for (const skill of seed) await store.put(skill)
      return store
    },
  })) {
    it(c.name, c.run)
  }

  it('runs a transaction on one connection, and releases it', async () => {
    log.length = 0
    const client = pgClient(pool)
    await client.transaction(async tx => tx.query('SELECT 1'))
    expect(log).toEqual(['client: BEGIN', 'client: SELECT 1', 'client: COMMIT', 'release'])
    log.length = 0
    await expect(
      client.transaction(async () => {
        throw new Error('stop')
      }),
    ).rejects.toThrow('stop')
    expect(log).toEqual(['client: BEGIN', 'client: ROLLBACK', 'release'])
  })
})
