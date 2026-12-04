import { describe, expect, it } from 'vitest'
import { InvalidSkillError } from '../src/index.ts'
import type { Skill } from '../src/index.ts'
import { fromFolder, skillMd, toFolder } from '../src/skill-md.ts'

const skill: Skill = {
  name: 'pdf-forms',
  description: 'Fill PDF forms. Use it when the user gives a PDF form: a tax form, for example.',
  license: 'MIT',
  metadata: { author: 'acme', version: '1.0' },
  'allowed-tools': 'Read Bash',
  tools: ['read_pdf'],
  model: { prefer: ['claude-sonnet'], minContextTokens: 32000 },
  triggers: [{ glob: '**/*.pdf' }, { keyword: 'form' }],
  pinned: true,
  body: '# PDF forms\n\nRead the form first.\n',
}

const text = `---
name: pdf-forms
description: "Fill PDF forms. Use it when the user gives a PDF form: a tax form, for example."
license: MIT
metadata:
  author: acme
  version: "1.0"
allowed-tools: Read Bash
tools:
  - read_pdf
model:
  prefer:
    - claude-sonnet
  minContextTokens: 32000
triggers:
  - glob: "**/*.pdf"
  - keyword: form
pinned: true
---

# PDF forms

Read the form first.
`

describe('the SKILL.md codec', () => {
  it('writes the frontmatter in schema order, then the body', () => {
    const encoded = skillMd.encode(skill)
    expect(encoded.value).toBe(text)
    expect(encoded.lost).toEqual([])
    expect(encoded.path).toBe('pdf-forms/SKILL.md')
  })

  it('reads what it writes (skill round trip)', () => {
    expect(skillMd.decode(skillMd.encode(skill).value)).toEqual(skill)
  })

  it('writes what it reads (text round trip)', () => {
    expect(skillMd.encode(skillMd.decode(text)).value).toBe(text)
  })

  it('reports the files, because one SKILL.md file cannot hold them', () => {
    const encoded = skillMd.encode({ ...skill, files: { 'a.md': 'A' } })
    expect(encoded.lost).toEqual(['files'])
  })

  it('reads a SKILL.md file of the Agent Skills format', () => {
    const read = skillMd.decode(
      '---\r\nname: hello\r\ndescription: Say hello.\r\n---\r\nSay hello to the user.\r\n',
    )
    expect(read).toEqual({
      name: 'hello',
      description: 'Say hello.',
      body: 'Say hello to the user.\r\n',
    })
  })

  it('keeps a long description on one line', () => {
    const description = 'word '.repeat(60).trim()
    const encoded = skillMd.encode({ name: 'a', description, body: '' })
    expect(encoded.value).toBe(`---\nname: a\ndescription: ${description}\n---\n\n`)
    expect(skillMd.decode(encoded.value).body).toBe('')
  })

  it('uses the name of the folder when the frontmatter has no name', () => {
    const read = skillMd.decode('---\ndescription: D\n---\n\nB', {
      path: 'skills/my-skill/SKILL.md',
    })
    expect(read.name).toBe('my-skill')
  })

  it('refuses a file with no frontmatter, bad YAML or a bad field', () => {
    expect(() => skillMd.decode('# Title')).toThrow(InvalidSkillError)
    expect(() => skillMd.decode('---\nname: [a\n---\n')).toThrow(InvalidSkillError)
    expect(() => skillMd.decode('---\n- a\n---\n')).toThrow(InvalidSkillError)
    expect(() => skillMd.decode('---\nname: a\ndescription: b\ncolour: red\n---\n')).toThrow(
      InvalidSkillError,
    )
  })

  it('writes and reads a folder with its files (folder round trip)', () => {
    const withFiles: Skill = { ...skill, files: { 'scripts/fill.py': 'x = 1\n', 'b.md': 'B' } }
    const folder = toFolder(withFiles)
    expect(Object.keys(folder).sort()).toEqual(['SKILL.md', 'b.md', 'scripts/fill.py'])
    expect(folder['SKILL.md']).toBe(text)
    expect(fromFolder(folder)).toEqual({
      ...withFiles,
      files: { 'b.md': 'B', 'scripts/fill.py': 'x = 1\n' },
    })
  })

  it('refuses a folder with no SKILL.md', () => {
    expect(() => fromFolder({ 'a.md': 'A' })).toThrow(InvalidSkillError)
  })
})
