import { describe, expect, it } from 'vitest'
import { ReadOnlyStoreError, parseSkill, sameSkill } from '../src/index.ts'
import type { Skill, SkillStore, StoredSkill } from '../src/index.ts'
import { CONTRACT_SKILLS, skillStoreContract } from '../src/contract.ts'

/** A small store for the test of the suite. It keeps each version in a list. */
function listStore(options: { writable?: boolean; sameKeepsVersion?: boolean } = {}): SkillStore {
  const history = new Map<string, StoredSkill[]>()
  const current = new Map<string, StoredSkill>()
  const writable = options.writable ?? true
  const put = async (input: Skill): Promise<StoredSkill> => {
    const skill = parseSkill(input)
    const last = current.get(skill.name)
    if (last && sameSkill(last.skill, skill) && options.sameKeepsVersion !== false) return last
    const versions = history.get(skill.name) ?? []
    const stored = { skill, version: versions.length + 1, updatedAt: new Date().toISOString() }
    history.set(skill.name, [...versions, stored])
    current.set(skill.name, stored)
    return stored
  }
  return {
    capabilities: { writable },
    async list() {
      return [...current.values()]
        .map(({ skill, version, updatedAt }) => ({
          name: skill.name,
          description: skill.description,
          version,
          updatedAt,
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    },
    async get(name, query) {
      if (query?.version === undefined) return current.get(name)
      return history.get(name)?.[query.version - 1]
    },
    async put(skill) {
      if (!writable) throw new ReadOnlyStoreError('test')
      return put(skill)
    },
    async delete(name) {
      if (!writable) throw new ReadOnlyStoreError('test')
      return current.delete(name)
    },
    async versions(name) {
      return (history.get(name) ?? []).map(({ version, updatedAt }) => ({ version, updatedAt }))
    },
    async seed(skills: Skill[]) {
      for (const skill of skills) await put(skill)
    },
  } as SkillStore & { seed(skills: Skill[]): Promise<void> }
}

async function seeded(options: Parameters<typeof listStore>[0], seed: Skill[]) {
  const store = listStore(options) as SkillStore & { seed(skills: Skill[]): Promise<void> }
  await store.seed(seed)
  return store
}

describe('the store contract suite', () => {
  describe('on a writable store with versions', () => {
    for (const c of skillStoreContract({
      writable: true,
      versions: true,
      create: seed => seeded({}, seed),
    }))
      it(c.name, c.run)
  })

  describe('on a read-only store', () => {
    for (const c of skillStoreContract({
      writable: false,
      versions: true,
      create: seed => seeded({ writable: false }, seed),
    })) {
      it(c.name, c.run)
    }
  })

  it('has cases for writes and versions only when the store has them', () => {
    const all = skillStoreContract({
      writable: true,
      versions: true,
      create: seed => seeded({}, seed),
    }).map(c => c.name)
    const readOnly = skillStoreContract({
      writable: false,
      versions: false,
      create: seed => seeded({ writable: false }, seed),
    }).map(c => c.name)
    expect(all.length).toBeGreaterThan(readOnly.length)
    expect(readOnly.some(name => name.includes('read-only'))).toBe(true)
  })

  it('fails a store that makes a version for the same content', async () => {
    const cases = skillStoreContract({
      writable: true,
      versions: true,
      create: seed => seeded({ sameKeepsVersion: false }, seed),
    })
    const results = await Promise.allSettled(cases.map(c => c.run()))
    expect(results.some(result => result.status === 'rejected')).toBe(true)
  })

  it('has skills with every field, files and Unicode', () => {
    expect(CONTRACT_SKILLS.some(skill => skill.files && skill.triggers && skill.model)).toBe(true)
    expect(CONTRACT_SKILLS.some(skill => /[^ -~\n]/.test(skill.body))).toBe(true)
  })
})
