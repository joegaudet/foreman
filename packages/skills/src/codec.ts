// The shape of a format codec (ADR 0021). A codec reads and writes one format. A field that
// the format cannot hold is reported in `lost`, not dropped in silence.
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import { InvalidSkillError, SKILL_META_FIELDS } from './model'
import type { Skill } from './model'

/** The result of `encode`. */
export interface Encoded<T> {
  /** The value in the format. */
  value: T
  /** The skill fields that the format cannot hold, in schema order. Empty when none. */
  lost: string[]
  /** The usual path of the file, when the format is a file. */
  path?: string
}

/** The options of `decode`. A codec uses them when the format does not hold the field. */
export interface DecodeOptions {
  /** The path of the file. Some codecs take the name of the skill from it. */
  path?: string
  /** The name of the skill. */
  name?: string
  /** The description of the skill. */
  description?: string
}

/** Reads and writes one format. */
export interface SkillCodec<T> {
  readonly format: string
  encode(skill: Skill): Encoded<T>
  decode(value: T, options?: DecodeOptions): Skill
}

type SkillField = keyof Skill

/** The fields of `skill` that have a value but are not in `kept`, in schema order. */
export function lostFields(skill: Skill, kept: readonly SkillField[]): string[] {
  const all: SkillField[] = [...SKILL_META_FIELDS, 'body', 'files']
  return all.filter(field => {
    if (kept.includes(field)) return false
    const value = skill[field]
    if (value === undefined) return false
    if (field === 'files') return Object.keys(value as object).length > 0
    return true
  })
}

/** Makes a skill name (lower case, digits and single hyphens) from a file or folder name. */
export function slugName(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '')
}

/** The last part of a path, with the suffix removed. */
export function baseName(path: string, suffix = ''): string {
  const parts = path.split(/[\\/]/).filter(part => part !== '')
  const last = parts.at(-1) ?? ''
  return suffix && last.toLowerCase().endsWith(suffix.toLowerCase())
    ? last.slice(0, last.length - suffix.length)
    : last
}

/** The name of the folder that holds a file. */
export function folderName(path: string): string {
  const parts = path.split(/[\\/]/).filter(part => part !== '')
  return parts.at(-2) ?? ''
}

const FRONTMATTER = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/

/**
 * Splits a Markdown file into its frontmatter text and its body. The body loses one empty
 * line after the frontmatter. `matter` is null when the file has no frontmatter.
 */
export function splitFrontmatter(text: string): { matter: string | null; body: string } {
  const match = FRONTMATTER.exec(text)
  if (!match) return { matter: null, body: text }
  const body = text.slice(match[0].length).replace(/^\r?\n/, '')
  return { matter: match[1] ?? '', body }
}

/** Joins frontmatter text and a body. It puts one empty line between them. */
export function joinFrontmatter(matter: string, body: string): string {
  const head = matter.endsWith('\n') || matter === '' ? matter : `${matter}\n`
  return `---\n${head}---\n\n${body}`
}

/** Parses YAML text to an object. It throws `InvalidSkillError` with `context`. */
export function parseYamlObject(text: string, context: string): Record<string, unknown> {
  let value: unknown
  try {
    value = parseYaml(text) ?? {}
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new InvalidSkillError(
      [{ path: '', message: `the YAML is not valid: ${message}` }],
      context,
    )
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidSkillError([{ path: '', message: 'the YAML must be a mapping' }], context)
  }
  return value as Record<string, unknown>
}

/** Writes an object as YAML. Long strings stay on one line. */
export function toYaml(value: unknown): string {
  return stringifyYaml(value, { lineWidth: 0 })
}

/** The first line of Markdown text with words, without heading marks. */
export function firstLine(text: string): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    const words = line.replace(/^\s*#+\s*/, '').trim()
    if (words !== '') return words.slice(0, 1024)
  }
  return undefined
}
