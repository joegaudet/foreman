// A skill store on SQL, with versions (ADR 0024). Two tables:
// - `<prefix>skill_versions`: each version of each skill (name, version, document, updated_at).
// - `<prefix>skills`: the current version of each skill.
// A delete removes the row of `<prefix>skills` and keeps the versions, so the numbers of later
// versions continue.
import {
  SkillStoreError,
  byName,
  isSkillName,
  parseSkill,
  sameSkill,
  skillDocument,
} from '@foreman-ts/skills'
import type { SkillStore, SkillVersion, StoredSkill } from '@foreman-ts/skills'
import type { SqlClient, SqlDialect, SqlExecutor } from './client'

export interface SqlSkillStoreOptions {
  client: SqlClient
  /** The prefix of the table names. The default is `foreman_`. */
  prefix?: string
  /** Make the tables when they do not exist. The default is true. */
  migrate?: boolean
}

export interface SqlSkillStore extends SkillStore {
  versions(name: string): Promise<SkillVersion[]>
}

const PREFIX = /^[a-z_][a-z0-9_]*$/

function checkPrefix(prefix: string): void {
  if (!PREFIX.test(prefix)) {
    throw new SkillStoreError(`The table prefix "${prefix}" is not a plain SQL name.`)
  }
}

/** The SQL that makes the tables. Use it with a migration tool and `migrate: false`. */
export function skillTablesSql(_dialect: SqlDialect, prefix = 'foreman_'): string[] {
  checkPrefix(prefix)
  return [
    `CREATE TABLE IF NOT EXISTS ${prefix}skill_versions (
  name TEXT NOT NULL,
  version INTEGER NOT NULL,
  document TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (name, version)
)`,
    `CREATE TABLE IF NOT EXISTS ${prefix}skills (
  name TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated_at TEXT NOT NULL
)`,
  ]
}

interface VersionRow {
  version: number
  document: string
  updated_at: string
}

/** Makes a store on SQL. It makes the tables unless `migrate` is false. */
export async function sqlSkillStore(options: SqlSkillStoreOptions): Promise<SqlSkillStore> {
  const { client } = options
  const prefix = options.prefix ?? 'foreman_'
  checkPrefix(prefix)
  const versionsTable = `${prefix}skill_versions`
  const skillsTable = `${prefix}skills`

  async function guard<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action()
    } catch (error) {
      if (error instanceof Error && error.name === 'InvalidSkillError') throw error
      const message = error instanceof Error ? error.message : String(error)
      throw new SkillStoreError(`The SQL skill store failed: ${message}`, { cause: error })
    }
  }

  function toStored(row: VersionRow): StoredSkill {
    return {
      skill: parseSkill(JSON.parse(row.document), 'SQL store'),
      version: Number(row.version),
      updatedAt: row.updated_at,
    }
  }

  async function currentRow(db: SqlExecutor, name: string): Promise<VersionRow | undefined> {
    const rows = await db.query<VersionRow>(
      `SELECT v.version, v.document, v.updated_at FROM ${versionsTable} v
       JOIN ${skillsTable} s ON s.name = v.name AND s.version = v.version
       WHERE s.name = ?`,
      [name],
    )
    return rows[0]
  }

  if (options.migrate !== false) {
    await guard(async () => {
      for (const sql of skillTablesSql(client.dialect, prefix)) await client.query(sql)
    })
  }

  return {
    capabilities: { writable: true },

    list() {
      return guard(async () => {
        const rows = await client.query<{
          name: string
          description: string
          version: number
          updated_at: string
        }>(`SELECT name, description, version, updated_at FROM ${skillsTable}`)
        return rows
          .map(row => ({
            name: row.name,
            description: row.description,
            version: Number(row.version),
            updatedAt: row.updated_at,
          }))
          .sort(byName)
      })
    },

    get(name, query) {
      return guard(async () => {
        if (!isSkillName(name)) return undefined
        if (query?.version === undefined) {
          const row = await currentRow(client, name)
          return row ? toStored(row) : undefined
        }
        if (!Number.isInteger(query.version)) return undefined
        const rows = await client.query<VersionRow>(
          `SELECT version, document, updated_at FROM ${versionsTable} WHERE name = ? AND version = ?`,
          [name, query.version],
        )
        return rows[0] ? toStored(rows[0]) : undefined
      })
    },

    async put(input) {
      const skill = parseSkill(input, 'SQL store')
      return guard(() =>
        client.transaction(async tx => {
          const now = await currentRow(tx, skill.name)
          if (now) {
            const stored = toStored(now)
            if (sameSkill(stored.skill, skill)) return stored
          }
          const [last] = await tx.query<{ version: number | null }>(
            `SELECT MAX(version) AS version FROM ${versionsTable} WHERE name = ?`,
            [skill.name],
          )
          const version = Number(last?.version ?? 0) + 1
          const updatedAt = new Date().toISOString()
          await tx.query(
            `INSERT INTO ${versionsTable} (name, version, document, updated_at) VALUES (?, ?, ?, ?)`,
            [skill.name, version, skillDocument(skill), updatedAt],
          )
          await tx.query(
            `INSERT INTO ${skillsTable} (name, description, version, updated_at) VALUES (?, ?, ?, ?)
             ON CONFLICT (name) DO UPDATE SET description = excluded.description,
               version = excluded.version, updated_at = excluded.updated_at`,
            [skill.name, skill.description, version, updatedAt],
          )
          return { skill, version, updatedAt }
        }),
      )
    },

    delete(name) {
      return guard(async () => {
        if (!isSkillName(name)) return false
        return client.transaction(async tx => {
          const rows = await tx.query(`SELECT name FROM ${skillsTable} WHERE name = ?`, [name])
          if (rows.length === 0) return false
          await tx.query(`DELETE FROM ${skillsTable} WHERE name = ?`, [name])
          return true
        })
      })
    },

    versions(name) {
      return guard(async () => {
        if (!isSkillName(name)) return []
        const rows = await client.query<{ version: number; updated_at: string }>(
          `SELECT version, updated_at FROM ${versionsTable} WHERE name = ? ORDER BY version`,
          [name],
        )
        return rows.map(row => ({ version: Number(row.version), updatedAt: row.updated_at }))
      })
    },
  }
}
