import { describe, expect, it } from 'vitest'
import { skillStoreContract } from '@foreman-ts/skills/contract'
import { memorySkillStore } from '../src/index.ts'

describe('memorySkillStore', () => {
  for (const c of skillStoreContract({
    writable: true,
    versions: true,
    create: async seed => memorySkillStore(seed),
  })) {
    it(c.name, c.run)
  }

  it('gives a copy, so a change to a result does not change the store', async () => {
    const store = memorySkillStore([{ name: 'a', description: 'A.', body: 'Body.' }])
    const first = await store.get('a')
    if (first) first.skill.body = 'Changed.'
    expect((await store.get('a'))?.skill.body).toBe('Body.')
  })
})
