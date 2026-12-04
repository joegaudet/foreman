// The `SKILL.md` codec: the native format (the Agent Skills folder format, ADR 0007).
import {
  folderName,
  joinFrontmatter,
  lostFields,
  parseYamlObject,
  splitFrontmatter,
  toYaml,
} from './codec'
import type { DecodeOptions, SkillCodec } from './codec'
import {
  InvalidSkillError,
  SKILL_META_FIELDS,
  canonicalSkill,
  parseSkill,
  splitSkill,
} from './model'
import type { Skill } from './model'

export type { DecodeOptions, Encoded, SkillCodec } from './codec'

const CONTEXT = 'SKILL.md'

/** Reads and writes the text of one `SKILL.md` file. The other files of the folder are lost. */
export const skillMd: SkillCodec<string> = {
  format: 'skill-md',

  encode(skill) {
    const { meta, body } = splitSkill(skill)
    return {
      value: joinFrontmatter(toYaml(meta), body),
      lost: lostFields(skill, [...SKILL_META_FIELDS, 'body']),
      path: `${skill.name}/SKILL.md`,
    }
  },

  decode(text, options: DecodeOptions = {}) {
    const { matter, body } = splitFrontmatter(text)
    if (matter === null) {
      throw new InvalidSkillError([{ path: '', message: 'the file has no frontmatter' }], CONTEXT)
    }
    const meta = parseYamlObject(matter, CONTEXT)
    const fallback = options.name ?? (options.path ? folderName(options.path) : undefined)
    if (meta['name'] === undefined && fallback) meta['name'] = fallback
    if (meta['description'] === undefined && options.description) {
      meta['description'] = options.description
    }
    return canonicalSkill(parseSkill({ ...meta, body }, CONTEXT))
  },
}

/** Writes a skill as a folder: `SKILL.md` and the other files, by relative path. */
export function toFolder(skill: Skill): Record<string, string> {
  const { files } = splitSkill(skill)
  return { 'SKILL.md': skillMd.encode(skill).value, ...files }
}

/** Reads a skill from a folder: `SKILL.md` and the other files, by relative path. */
export function fromFolder(folder: Record<string, string>, options: DecodeOptions = {}): Skill {
  const { 'SKILL.md': text, ...files } = folder
  if (text === undefined) {
    throw new InvalidSkillError([{ path: '', message: 'the folder has no SKILL.md' }], CONTEXT)
  }
  const skill = skillMd.decode(text, options)
  return canonicalSkill(parseSkill({ ...skill, files }, CONTEXT))
}
