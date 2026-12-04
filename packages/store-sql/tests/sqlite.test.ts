import Database from 'better-sqlite3'
import { join } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import { skillStoreContract } from '@foreman-ts/skills/contract'
import { SkillStoreError } from '@foreman-ts/skills'
import { skillTablesSql, sqlSkillStore, sqliteClient } from '../src/index.ts'

describe('sqlSkillStore on SQLite (better-sqlite3)', () => {
  const opened: Database.Database[] = []
  for (const c of skillStoreContract({
    writable: true,
    versions: true,
    async create(seed) {
      const db = new Database(':memory:')
      opened.push(db)
      const store = await sqlSkillStore({ client: sqliteClient(db) })
      for (const skill of seed) await store.put(skill)
      return store
    },
    async dispose() {
      opened.splice(0).forEach(db => db.close())
    },
  })) {
    it(c.name, c.run)
  }

  it('makes the two tables, with a prefix', async () => {
    const db = new Database(':memory:')
    await sqlSkillStore({ client: sqliteClient(db), prefix: 'app_' })
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as { name: string }[]
    expect(tables.map(table => table.name)).toEqual(['app_skill_versions', 'app_skills'])
    db.close()
  })

  it('refuses a prefix that is not a plain SQL name', async () => {
    const db = new Database(':memory:')
    await expect(sqlSkillStore({ client: sqliteClient(db), prefix: 'x; DROP' })).rejects.toThrow(
      SkillStoreError,
    )
    db.close()
  })

  it('does not make the tables with migrate: false', async () => {
    const db = new Database(':memory:')
    const store = await sqlSkillStore({ client: sqliteClient(db), migrate: false })
    await expect(store.list()).rejects.toThrow(SkillStoreError)
    for (const sql of skillTablesSql('sqlite')) db.exec(sql)
    expect(await store.list()).toEqual([])
    db.close()
  })

  it('keeps the skills in a database file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'foreman-sqlite-'))
    const file = join(dir, 'skills.db')
    const first = new Database(file)
    const store = await sqlSkillStore({ client: sqliteClient(first) })
    await store.put({ name: 'a', description: 'A.', body: 'One.' })
    await store.put({ name: 'a', description: 'A.', body: 'Two.' })
    first.close()
    const second = new Database(file)
    const again = await sqlSkillStore({ client: sqliteClient(second) })
    expect((await again.get('a'))?.skill.body).toBe('Two.')
    expect((await again.versions('a')).map(v => v.version)).toEqual([1, 2])
    second.close()
    await rm(dir, { recursive: true, force: true })
  })

  it('runs puts at the same time one after the other', async () => {
    const db = new Database(':memory:')
    const store = await sqlSkillStore({ client: sqliteClient(db) })
    const results = await Promise.all(
      ['One.', 'Two.', 'Three.'].map(body => store.put({ name: 'a', description: 'A.', body })),
    )
    expect(results.map(result => result.version)).toEqual([1, 2, 3])
    db.close()
  })

  it('rolls back a transaction that fails', async () => {
    const db = new Database(':memory:')
    const client = sqliteClient(db)
    await client.query('CREATE TABLE t (x INTEGER)')
    await expect(
      client.transaction(async tx => {
        await tx.query('INSERT INTO t (x) VALUES (?)', [1])
        throw new Error('stop')
      }),
    ).rejects.toThrow('stop')
    expect(await client.query('SELECT x FROM t')).toEqual([])
    db.close()
  })
})
