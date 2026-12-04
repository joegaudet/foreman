import { describe, expect, it } from 'vitest'
import type { Skill } from '../src/index.ts'
import { copilotInstructions, copilotPathInstructions } from '../src/copilot.ts'
import { fullSkill } from './fixtures.ts'

describe('the Copilot repository instructions codec', () => {
  const text = 'Use TypeScript.\n'

  it('reads and writes .github/copilot-instructions.md (both round trips)', () => {
    const skill = copilotInstructions.decode(text)
    expect(skill).toEqual({
      name: 'copilot-instructions',
      description: 'Use TypeScript.',
      body: text,
    })
    const encoded = copilotInstructions.encode(skill)
    expect(encoded.path).toBe('.github/copilot-instructions.md')
    expect(encoded.value).toBe(text)
    expect(copilotInstructions.decode(encoded.value, { description: 'Use TypeScript.' })).toEqual(
      skill,
    )
  })

  it('reports the fields that it cannot hold', () => {
    expect(copilotInstructions.encode(fullSkill).lost).toContain('triggers')
  })
})

describe('the Copilot path instructions codec', () => {
  const text = `---
description: Rules for the tests.
applyTo: "**/*.test.ts,tests/**"
---

Use Vitest.
`
  const skill: Skill = {
    name: 'testing',
    description: 'Rules for the tests.',
    triggers: [{ glob: '**/*.test.ts' }, { glob: 'tests/**' }],
    body: 'Use Vitest.\n',
  }

  it('reads a *.instructions.md file', () => {
    expect(
      copilotPathInstructions.decode(text, {
        path: '.github/instructions/testing.instructions.md',
      }),
    ).toEqual(skill)
  })

  it('reads what it writes (skill round trip)', () => {
    const encoded = copilotPathInstructions.encode(skill)
    expect(encoded.path).toBe('.github/instructions/testing.instructions.md')
    expect(encoded.lost).toEqual([])
    expect(copilotPathInstructions.decode(encoded.value, { path: encoded.path ?? '' })).toEqual(
      skill,
    )
  })

  it('writes what it reads (text round trip)', () => {
    const read = copilotPathInstructions.decode(text, { name: 'testing' })
    expect(copilotPathInstructions.encode(read).value).toBe(text)
  })

  it('writes no applyTo when the skill has no glob', () => {
    const encoded = copilotPathInstructions.encode({ name: 'a', description: 'b', body: 'c' })
    expect(encoded.value).toBe('---\ndescription: b\n---\n\nc')
  })

  it('reports the fields and the triggers that it cannot hold', () => {
    expect(copilotPathInstructions.encode(fullSkill).lost).toEqual([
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
})
