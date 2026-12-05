// The Copilot codecs: `.github/copilot-instructions.md` (the whole repository) and
// `.github/instructions/<name>.instructions.md` (files that match `applyTo`).
import {
  baseName,
  firstLine,
  joinFrontmatter,
  lostFields,
  parseYamlObject,
  slugName,
  splitFrontmatter,
  toYaml,
} from './codec'
import type { DecodeOptions, SkillCodec } from './codec'
import { canonicalSkill, parseSkill } from './model'
import type { Skill } from './model'
import { plainCodec } from './plain'
import { globTriggers, globsOf } from './triggers'

export type { DecodeOptions, Encoded, SkillCodec } from './codec'

/** `.github/copilot-instructions.md`: the file is the body. */
export const copilotInstructions = plainCodec({
  format: 'copilot-instructions',
  file: '.github/copilot-instructions.md',
  name: 'copilot-instructions',
  nested: false,
})

const SUFFIX = '.instructions.md'
const CONTEXT = SUFFIX

/** `<name>.instructions.md`: `description` and `applyTo` (globs with commas) in frontmatter. */
export const copilotPathInstructions: SkillCodec<string> = {
  format: 'copilot-path-instructions',

  encode(skill) {
    const { globs, others } = globsOf(skill)
    const matter: Record<string, string> = { description: skill.description }
    if (globs.length > 0) matter['applyTo'] = globs.join(',')
    const kept: (keyof Skill)[] = ['name', 'description', 'body']
    if (!others) kept.push('triggers')
    return {
      value: joinFrontmatter(toYaml(matter), skill.body),
      lost: lostFields(skill, kept),
      path: `.github/instructions/${skill.name}${SUFFIX}`,
    }
  },

  decode(text, options: DecodeOptions = {}) {
    const { matter, body } = splitFrontmatter(text)
    const fields = matter === null ? {} : parseYamlObject(matter, CONTEXT)
    const name = options.name ?? (options.path ? slugName(baseName(options.path, SUFFIX)) : '')
    const description =
      typeof fields['description'] === 'string' && fields['description'] !== ''
        ? fields['description']
        : (options.description ?? firstLine(body) ?? 'Copilot instructions.')
    const skill: Skill = { name, description, body }
    const triggers = globTriggers(fields['applyTo'])
    if (triggers) skill.triggers = triggers
    return canonicalSkill(parseSkill(skill, CONTEXT))
  },
}
