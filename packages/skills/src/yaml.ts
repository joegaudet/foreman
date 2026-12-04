// The YAML codec: the skill as one YAML mapping. It holds every field.
import { parseYamlObject, toYaml } from './codec'
import type { SkillCodec } from './codec'
import { canonicalSkill, parseSkill } from './model'

export type { DecodeOptions, Encoded, SkillCodec } from './codec'

const CONTEXT = 'YAML'

export const yaml: SkillCodec<string> = {
  format: 'yaml',

  encode(skill) {
    return { value: toYaml(canonicalSkill(skill)), lost: [], path: `${skill.name}.skill.yaml` }
  },

  decode(text) {
    return canonicalSkill(parseSkill(parseYamlObject(text, CONTEXT), CONTEXT))
  },
}
