// A skill store in memory, with versions. It is for tests, demos and short sessions.
import { byName, parseSkill, sameSkill, summarize } from '@foreman-ts/skills'
import type { Skill, SkillStore, SkillVersion, StoredSkill } from '@foreman-ts/skills'

export interface MemorySkillStore extends SkillStore {
  versions(name: string): Promise<SkillVersion[]>
}

function copy(stored: StoredSkill): StoredSkill {
  return structuredClone(stored)
}

/** Makes a store in memory. The seed skills get version 1. */
export function memorySkillStore(seed: readonly Skill[] = []): MemorySkillStore {
  const history = new Map<string, StoredSkill[]>()
  const current = new Map<string, StoredSkill>()

  const put = (input: Skill): StoredSkill => {
    const skill = structuredClone(parseSkill(input, 'memory store'))
    const now = current.get(skill.name)
    if (now && sameSkill(now.skill, skill)) return copy(now)
    const versions = history.get(skill.name) ?? []
    const stored: StoredSkill = {
      skill,
      version: (versions.at(-1)?.version ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    }
    history.set(skill.name, [...versions, stored])
    current.set(skill.name, stored)
    return copy(stored)
  }

  for (const skill of seed) put(skill)

  return {
    capabilities: { writable: true },
    async list() {
      return [...current.values()].map(summarize).sort(byName)
    },
    async get(name, options) {
      const found =
        options?.version === undefined
          ? current.get(name)
          : history.get(name)?.find(item => item.version === options.version)
      return found ? copy(found) : undefined
    },
    async put(skill) {
      return put(skill)
    },
    async delete(name) {
      return current.delete(name)
    },
    async versions(name) {
      return (history.get(name) ?? []).map(({ version, updatedAt }) => ({ version, updatedAt }))
    },
  }
}
