import pg from 'pg'
import { afterAll, describe, it } from 'vitest'
import { skillStoreContract } from '@foreman-ts/skills/contract'
import { pgClient, sqlSkillStore } from '../../src/index.ts'

// The store on a real Postgres server. Run it with FOREMAN_PG_URL, for example
// FOREMAN_PG_URL=postgres://postgres:postgres@localhost:5432/postgres. Each case makes its own
// tables, and the test drops them at the end.
const url = process.env['FOREMAN_PG_URL']
if (!url) throw new Error('Set FOREMAN_PG_URL to run the live Postgres test.')

const pool = new pg.Pool({ connectionString: url })
const run = `live_${Date.now()}_`
const prefixes: string[] = []

afterAll(async () => {
  for (const prefix of prefixes) {
    await pool.query(`DROP TABLE IF EXISTS ${prefix}skills, ${prefix}skill_versions`)
  }
  await pool.end()
})

describe('sqlSkillStore on Postgres (pg)', () => {
  for (const c of skillStoreContract({
    writable: true,
    versions: true,
    async create(seed) {
      const prefix = `${run}${prefixes.length}_`
      prefixes.push(prefix)
      const store = await sqlSkillStore({ client: pgClient(pool), prefix })
      for (const skill of seed) await store.put(skill)
      return store
    },
  })) {
    it(c.name, c.run)
  }
})
