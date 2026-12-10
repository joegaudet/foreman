// The AGENTS.md codec. The file is the body. AGENTS.md has no name and no description.
import { plainCodec } from './plain'

export type { DecodeOptions, Encoded, SkillCodec } from './codec'

export const agentsMd = plainCodec({
  format: 'agents-md',
  file: 'AGENTS.md',
  name: 'agents',
  nested: true,
})
