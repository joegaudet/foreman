import { describe, expect, it } from 'vitest'
import type { Skill } from '../src/index.ts'
import { agentsMd } from '../src/agents-md.ts'
import { claudeMd } from '../src/claude-md.ts'
import { fullSkill } from './fixtures.ts'

const text = '# Project rules\n\nUse pnpm. Run the gate before each commit.\n'

describe.each([
  { codec: agentsMd, file: 'AGENTS.md', name: 'agents' },
  { codec: claudeMd, file: 'CLAUDE.md', name: 'claude' },
])('the $file codec', ({ codec, file, name }) => {
  it('reads the file as the body, with a name and a description', () => {
    expect(codec.decode(text)).toEqual({ name, description: 'Project rules', body: text })
  })

  it('takes the name and the description from the options', () => {
    const skill = codec.decode(text, { name: 'rules', description: 'The rules.' })
    expect(skill).toEqual({ name: 'rules', description: 'The rules.', body: text })
  })

  it('gives a description to an empty file', () => {
    expect(codec.decode('').description).toBe(`The instructions of ${file}.`)
  })

  it('writes what it reads (text round trip)', () => {
    expect(codec.encode(codec.decode(text)).value).toBe(text)
  })

  it('reads what it writes, with the name and the description as options (skill round trip)', () => {
    const skill: Skill = { name: 'rules', description: 'The rules.', body: text }
    const encoded = codec.encode(skill)
    expect(encoded.path).toBe(file)
    expect(codec.decode(encoded.value, { name: 'rules', description: 'The rules.' })).toEqual(skill)
  })

  it('reports each field that the file cannot hold', () => {
    expect(codec.encode(fullSkill).lost).toEqual([
      'name',
      'description',
      'license',
      'compatibility',
      'metadata',
      'allowed-tools',
      'tools',
      'rules',
      'livery',
      'model',
      'triggers',
      'pinned',
      'files',
    ])
  })

  it('writes a skill with one folder glob as a file in that folder', () => {
    const skill: Skill = {
      name: 'web',
      description: 'Web rules.',
      triggers: [{ glob: 'packages/web/**' }],
      body: 'Use Ember.\n',
    }
    const encoded = codec.encode(skill)
    expect(encoded.path).toBe(`packages/web/${file}`)
    expect(encoded.lost).toEqual(['name', 'description'])
    const read = codec.decode(encoded.value, { path: encoded.path ?? '' })
    expect(read).toEqual({
      name: `packages-web-${name}`,
      description: 'Use Ember.',
      triggers: [{ glob: 'packages/web/**' }],
      body: 'Use Ember.\n',
    })
  })
})
