// The JSON codec: the skill as one JSON object. It holds every field.
import type { SkillCodec } from './codec'
import { InvalidSkillError, canonicalSkill, parseSkill } from './model'

export type { DecodeOptions, Encoded, SkillCodec } from './codec'

const CONTEXT = 'JSON'

export const json: SkillCodec<string> = {
  format: 'json',

  encode(skill) {
    return {
      value: `${JSON.stringify(canonicalSkill(skill), null, 2)}\n`,
      lost: [],
      path: `${skill.name}.skill.json`,
    }
  },

  decode(text) {
    let value: unknown
    try {
      value = JSON.parse(text)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new InvalidSkillError(
        [{ path: '', message: `the JSON is not valid: ${message}` }],
        CONTEXT,
      )
    }
    return canonicalSkill(parseSkill(value, CONTEXT))
  },
}
