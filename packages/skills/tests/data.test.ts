import { describe, expect, it } from 'vitest'
import { InvalidSkillError } from '../src/index.ts'
import { json } from '../src/json.ts'
import { yaml } from '../src/yaml.ts'
import { fullSkill } from './fixtures.ts'

describe('the JSON codec', () => {
  it('holds every field (skill round trip)', () => {
    const encoded = json.encode(fullSkill)
    expect(encoded.lost).toEqual([])
    expect(encoded.path).toBe('pdf-forms.skill.json')
    expect(json.decode(encoded.value)).toEqual(fullSkill)
  })

  it('writes what it reads (text round trip)', () => {
    const text = json.encode(fullSkill).value
    expect(text.endsWith('}\n')).toBe(true)
    expect(json.encode(json.decode(text)).value).toBe(text)
  })

  it('refuses text that is not JSON, or not a skill', () => {
    expect(() => json.decode('{')).toThrow(InvalidSkillError)
    expect(() => json.decode('{"name":"a"}')).toThrow(InvalidSkillError)
  })
})

describe('the YAML codec', () => {
  it('holds every field (skill round trip)', () => {
    const encoded = yaml.encode(fullSkill)
    expect(encoded.lost).toEqual([])
    expect(encoded.path).toBe('pdf-forms.skill.yaml')
    expect(yaml.decode(encoded.value)).toEqual(fullSkill)
  })

  it('writes what it reads (text round trip)', () => {
    const text = 'name: a\ndescription: b\nbody: |\n  Line one.\n  Line two.\n'
    expect(yaml.encode(yaml.decode(text)).value).toBe(text)
  })

  it('refuses text that is not YAML, or not a skill', () => {
    expect(() => yaml.decode('a: [')).toThrow(InvalidSkillError)
    expect(() => yaml.decode('- a')).toThrow(InvalidSkillError)
    expect(() => yaml.decode('name: a')).toThrow(InvalidSkillError)
  })
})
