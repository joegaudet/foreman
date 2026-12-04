// The CLAUDE.md codec. The file is the body. CLAUDE.md has no name and no description.
import { plainCodec } from './plain'

export type { DecodeOptions, Encoded, SkillCodec } from './codec'

export const claudeMd = plainCodec({
  format: 'claude-md',
  file: 'CLAUDE.md',
  name: 'claude',
  nested: true,
})
