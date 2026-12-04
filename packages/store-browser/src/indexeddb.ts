// A skill store on IndexedDB, with versions (ADR 0024). The `versions` object store keeps each
// version; the `current` object store points to the current version of each skill. A delete
// removes only the pointer, so the numbers of later versions continue.
import { openDB } from 'idb'
import type { DBSchema, IDBPDatabase } from 'idb'
import { byName, parseSkill, sameSkill } from '@foreman-ts/skills'
import type { Skill, SkillStore, SkillVersion, StoredSkill } from '@foreman-ts/skills'

interface VersionRecord {
  name: string
  version: number
  skill: Skill
  updatedAt: string
}

interface CurrentRecord {
  name: string
  description: string
  version: number
  updatedAt: string
}

interface SkillDb extends DBSchema {
  versions: { key: [string, number]; value: VersionRecord }
  current: { key: string; value: CurrentRecord }
}

export interface IndexedDbSkillStoreOptions {
  /** The name of the database. The default is `foreman-skills`. */
  database?: string
}

export interface IndexedDbSkillStore extends SkillStore {
  versions(name: string): Promise<SkillVersion[]>
  /** Closes the database. */
  close(): void
}

const SCHEMA_VERSION = 1

function stored(record: VersionRecord): StoredSkill {
  return { skill: record.skill, version: record.version, updatedAt: record.updatedAt }
}

function rangeOf(name: string): IDBKeyRange {
  return IDBKeyRange.bound([name, 0], [name, Number.MAX_SAFE_INTEGER])
}

/** Opens a store on IndexedDB. It uses the global `indexedDB`. */
export async function indexedDbSkillStore(
  options: IndexedDbSkillStoreOptions = {},
): Promise<IndexedDbSkillStore> {
  const db: IDBPDatabase<SkillDb> = await openDB<SkillDb>(
    options.database ?? 'foreman-skills',
    SCHEMA_VERSION,
    {
      upgrade(database) {
        database.createObjectStore('versions', { keyPath: ['name', 'version'] })
        database.createObjectStore('current', { keyPath: 'name' })
      },
    },
  )

  return {
    capabilities: { writable: true },

    async list() {
      const all = await db.getAll('current')
      return all
        .map(({ name, description, version, updatedAt }) => ({
          name,
          description,
          version,
          updatedAt,
        }))
        .sort(byName)
    },

    async get(name, query) {
      let version = query?.version
      if (version === undefined) {
        const current = await db.get('current', name)
        if (!current) return undefined
        version = current.version
      }
      if (!Number.isInteger(version)) return undefined
      const record = await db.get('versions', [name, version])
      return record ? stored(record) : undefined
    },

    async put(input) {
      const skill = parseSkill(input, 'IndexedDB store')
      // No await of other work inside the transaction: IndexedDB commits it when it is idle.
      const tx = db.transaction(['versions', 'current'], 'readwrite')
      const versions = tx.objectStore('versions')
      const currentStore = tx.objectStore('current')
      const current = await currentStore.get(skill.name)
      if (current) {
        const record = await versions.get([skill.name, current.version])
        if (record && sameSkill(record.skill, skill)) {
          await tx.done
          return stored(record)
        }
      }
      const keys = await versions.getAllKeys(rangeOf(skill.name))
      const last = keys.reduce((max, [, version]) => Math.max(max, version), 0)
      const record: VersionRecord = {
        name: skill.name,
        version: last + 1,
        skill,
        updatedAt: new Date().toISOString(),
      }
      await versions.put(record)
      await currentStore.put({
        name: skill.name,
        description: skill.description,
        version: record.version,
        updatedAt: record.updatedAt,
      })
      await tx.done
      return stored(record)
    },

    async delete(name) {
      const tx = db.transaction('current', 'readwrite')
      const found = await tx.store.get(name)
      if (found) await tx.store.delete(name)
      await tx.done
      return found !== undefined
    },

    async versions(name) {
      const records = await db.getAll('versions', rangeOf(name))
      return records
        .map(({ version, updatedAt }) => ({ version, updatedAt }))
        .sort((a, b) => a.version - b.version)
    },

    close() {
      db.close()
    },
  }
}
