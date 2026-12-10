import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { liverySchema, skillSchema } from '../src/index.ts'

const ajv = new Ajv2020({ allErrors: true, strict: true, validateFormats: false })
const checkSkill = ajv.compile(skillSchema)
const checkLivery = ajv.compile(liverySchema)

const skill = {
  name: 'trip-planner',
  description: 'Plans a trip. Use it when the user asks for an itinerary.',
  license: 'MIT',
  metadata: { owner: 'travel-team' },
  tools: ['search_flights', 'book_hotel'],
  rules: ['no-red-eye'],
  livery: 'travel',
  model: { prefer: ['claude-sonnet', 'gpt-5'], minContextTokens: 32000 },
  triggers: [
    { keyword: 'itinerary' },
    { glob: 'trips/**/*.md' },
    { route: 'trips.*' },
    { agent: 'planner' },
  ],
  pinned: false,
}

const livery = {
  name: 'Workbench',
  tokens: {
    light: { background: '#ffffff', foreground: '#18181b', primary: '#b45309' },
    dark: { background: '#09090b', foreground: '#fafafa', primary: '#f59e0b' },
    fonts: { body: 'Inter, sans-serif' },
    radius: 'medium',
    density: 'comfortable',
  },
  personas: [
    {
      agent: 'planner',
      name: 'Pat',
      avatar: 'https://example.com/pat.png',
      accent: '#f59e0b',
      greeting: 'Where do you want to go?',
      voice: 'alloy',
      indicator: 'orb',
    },
  ],
  launcher: { mode: 'side-panel', header: 'Trip planner' },
}

describe('the skill JSON Schema', () => {
  it('accepts the Agent Skills frontmatter with the Foreman fields', () => {
    expect(checkSkill(skill), JSON.stringify(checkSkill.errors)).toBe(true)
    expect(checkSkill({ name: 'pdf', description: 'Reads PDF files.' })).toBe(true)
  })

  it('refuses a name that the Agent Skills format does not allow', () => {
    for (const name of ['Trip', '-trip', 'trip-', 'trip--planner', 'x'.repeat(65), ''])
      expect(checkSkill({ ...skill, name }), name).toBe(false)
  })

  it('refuses a skill with no description, an unknown field, or a wrong trigger', () => {
    expect(checkSkill({ name: 'x' })).toBe(false)
    expect(checkSkill({ ...skill, colour: 'red' })).toBe(false)
    expect(checkSkill({ ...skill, triggers: [{ weather: 'rain' }] })).toBe(false)
    expect(checkSkill({ ...skill, triggers: [{ glob: '*.md', route: 'x' }] })).toBe(false)
  })
})

describe('the livery JSON Schema', () => {
  it('accepts a livery with tokens, personas and a launcher', () => {
    expect(checkLivery(livery), JSON.stringify(checkLivery.errors)).toBe(true)
  })

  it('refuses an unknown launcher mode or indicator preset', () => {
    expect(checkLivery({ ...livery, launcher: { mode: 'popup' } })).toBe(false)
    expect(
      checkLivery({ ...livery, personas: [{ agent: 'a', name: 'A', indicator: 'sparkles' }] }),
    ).toBe(false)
  })

  it('needs the light and the dark tokens', () => {
    expect(checkLivery({ ...livery, tokens: { light: livery.tokens.light } })).toBe(false)
  })
})

describe('the JSON files of the schemas', () => {
  it('are the same as the schemas (run `pnpm --filter @foreman-ts/protocol json`)', () => {
    for (const [file, schema] of [
      ['skill.schema.json', skillSchema],
      ['livery.schema.json', liverySchema],
    ] as const) {
      const json = readFileSync(new URL(`../json/${file}`, import.meta.url), 'utf8')
      expect(JSON.parse(json), file).toEqual(JSON.parse(JSON.stringify(schema)))
    }
  })
})
