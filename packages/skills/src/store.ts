// The SkillStore interface (ADR 0007, ADR 0023). Each store package implements it, and each
// one runs the contract suite of `@foreman-ts/skills/contract`.
import { canonicalSkill } from './model'
import type { Skill } from './model'

/** A skill in a store, with its version. */
export interface StoredSkill {
  skill: Skill
  /** The version: 1 for the first `put`, then one more for each change. */
  version: number
  /** The time of the version, as ISO 8601. */
  updatedAt: string
}

/** One line of `list`. */
export interface SkillSummary {
  name: string
  description: string
  version: number
  updatedAt: string
}

/** One entry of `versions`. */
export interface SkillVersion {
  version: number
  updatedAt: string
}

export interface SkillStoreCapabilities {
  /** False when `put` and `delete` throw `ReadOnlyStoreError`. */
  writable: boolean
  /**
   * The skill fields that the store keeps, when it cannot keep all of them. `put` drops the
   * other fields and gives their names in `lost`.
   */
  fields?: readonly (keyof Skill)[]
}

export interface SkillStore {
  readonly capabilities: SkillStoreCapabilities
  /** The current skills, in name order. */
  list(): Promise<SkillSummary[]>
  /** The current skill, or one version of it. Undefined when there is none. */
  get(name: string, options?: { version?: number }): Promise<StoredSkill | undefined>
  /**
   * Adds or replaces a skill. It throws `InvalidSkillError` for a skill that is not valid. When
   * the content does not change, it gives the current version and makes no new version.
   */
  put(skill: Skill): Promise<StoredSkill & { lost?: string[] }>
  /** Deletes a skill. False when the store has no skill with this name. */
  delete(name: string): Promise<boolean>
  /** The versions of a skill, oldest first. Only a store that keeps versions has it. */
  versions?(name: string): Promise<SkillVersion[]>
}

/** The store cannot change. */
export class ReadOnlyStoreError extends Error {
  constructor(store: string) {
    super(`The ${store} skill store is read-only.`)
    this.name = 'ReadOnlyStoreError'
  }
}

/** A store operation failed. `cause` has the error of the backend. */
export class SkillStoreError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'SkillStoreError'
  }
}

/** The canonical JSON text of a skill. Two skills with the same content have the same text. */
export function skillDocument(skill: Skill): string {
  return JSON.stringify(canonicalSkill(skill))
}

/** True when two skills have the same content. */
export function sameSkill(a: Skill, b: Skill): boolean {
  return skillDocument(a) === skillDocument(b)
}

/** The summary of a stored skill. */
export function summarize({ skill, version, updatedAt }: StoredSkill): SkillSummary {
  return { name: skill.name, description: skill.description, version, updatedAt }
}

/** Sorts by name, with a fixed order that does not depend on the locale. */
export function byName<T extends { name: string }>(a: T, b: T): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}
