import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { skillStoreContract } from '@foreman-ts/skills/contract'
import type { SkillStore } from '@foreman-ts/skills'
import { indexedDbSkillStore } from '../src/index.ts'

let count = 0
const freshName = () => `foreman-skills-test-${++count}`

describe('indexedDbSkillStore', () => {
  for (const c of skillStoreContract({
    writable: true,
    versions: true,
    async create(seed) {
      const store = await indexedDbSkillStore({ database: freshName() })
      for (const skill of seed) await store.put(skill)
      return store
    },
    async dispose(store: SkillStore) {
      ;(store as Awaited<ReturnType<typeof indexedDbSkillStore>>).close()
    },
  })) {
    it(c.name, c.run)
  }

  it('keeps the skills and the versions when the database opens again', async () => {
    const database = freshName()
    const first = await indexedDbSkillStore({ database })
    await first.put({ name: 'a', description: 'A.', body: 'One.' })
    await first.put({ name: 'a', description: 'A.', body: 'Two.' })
    first.close()
    const second = await indexedDbSkillStore({ database })
    expect((await second.get('a'))?.skill.body).toBe('Two.')
    expect((await second.versions('a')).map(v => v.version)).toEqual([1, 2])
    second.close()
  })

  it('keeps the stores of two databases apart', async () => {
    const one = await indexedDbSkillStore({ database: freshName() })
    const two = await indexedDbSkillStore({ database: freshName() })
    await one.put({ name: 'a', description: 'A.', body: '' })
    expect(await two.list()).toEqual([])
    one.close()
    two.close()
  })
})
