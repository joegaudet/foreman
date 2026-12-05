import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { skillStoreContract } from '@foreman-ts/skills/contract'
import { pgliteClient, sqlSkillStore } from '../src/index.ts'

// One PGlite database for the file: it is slow to start. Each case has its own prefix.
let db: PGlite
let count = 0
beforeAll(async () => {
  db = await PGlite.create()
})
afterAll(async () => {
  await db.close()
})

describe('sqlSkillStore on Postgres (PGlite)', () => {
  for (const c of skillStoreContract({
    writable: true,
    versions: true,
    async create(seed) {
      const store = await sqlSkillStore({ client: pgliteClient(db), prefix: `t${++count}_` })
      for (const skill of seed) await store.put(skill)
      return store
    },
  })) {
    it(c.name, c.run)
  }

  it('converts the placeholders to $1, $2 for Postgres', async () => {
    const client = pgliteClient(db)
    expect(
      await client.query<{ a: number; b: string }>('SELECT ?::int AS a, ? AS b', [1, 'x']),
    ).toEqual([{ a: 1, b: 'x' }])
  })

  it('rolls back a transaction that fails', async () => {
    const client = pgliteClient(db)
    await client.query('CREATE TABLE rollback_test (x INTEGER)')
    await expect(
      client.transaction(async tx => {
        await tx.query('INSERT INTO rollback_test (x) VALUES (?)', [1])
        throw new Error('stop')
      }),
    ).rejects.toThrow('stop')
    expect(await client.query('SELECT x FROM rollback_test')).toEqual([])
  })
})
