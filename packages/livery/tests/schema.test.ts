import { describe, expect, it } from 'vitest'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { liverySchema as protocolSchema } from '@foreman-ts/protocol'
import {
  InvalidLiveryError,
  SCHEMA_KEYWORDS,
  defaultLivery,
  exampleLiveries,
  liverySchema,
  parseLivery,
  toLivery,
  validateLivery,
} from '../src/index.ts'
import type { Livery } from '../src/index.ts'

const minimal = (): Livery => ({
  name: 'test',
  tokens: { light: { primary: '#000000' }, dark: { primary: '#ffffff' } },
  launcher: { mode: 'bubble' },
})

const issuesOf = (value: unknown) => {
  const result = validateLivery(value)
  return result.ok ? [] : result.issues
}

/** Each keyword that a schema node uses, at any depth. */
function keywordsOf(schema: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(schema)) {
    for (const item of schema) keywordsOf(item, found)
  } else if (typeof schema === 'object' && schema !== null) {
    for (const [key, value] of Object.entries(schema)) {
      found.add(key)
      if (key === 'properties') {
        for (const child of Object.values(value as object)) keywordsOf(child, found)
      } else if (key === 'items' || key === 'additionalProperties') {
        keywordsOf(value, found)
      }
    }
  }
  return found
}

describe('the livery schema', () => {
  it('is the schema of @foreman-ts/protocol (ADR 0013)', () => {
    expect(liverySchema).toBe(protocolSchema)
  })

  it('uses only keywords that the validator knows', () => {
    const unknown = [...keywordsOf(liverySchema)].filter(key => !SCHEMA_KEYWORDS.includes(key))
    expect(unknown).toEqual([])
  })
})

describe('validateLivery', () => {
  it('accepts a minimal livery and gives it back', () => {
    const result = validateLivery(minimal())
    expect(result).toEqual({ ok: true, livery: minimal() })
  })

  it('accepts all the fields of the schema', () => {
    const full: Livery = {
      $schema: 'https://joegaudet.com/foreman/schemas/livery.schema.json',
      name: 'full',
      tokens: {
        light: { background: '#ffffff', foreground: '#111111', ring: 'oklch(0.7 0.1 60)' },
        dark: { background: '#000000', foreground: '#eeeeee' },
        fonts: { body: 'Inter, sans-serif', heading: 'Inter', mono: 'JetBrains Mono' },
        radius: 'large',
        density: 'compact',
      },
      personas: [
        {
          agent: 'writer',
          name: 'Wren',
          avatar: '/wren.png',
          accent: '#b45309',
          greeting: 'Hello.',
          voice: 'alloy',
          indicator: 'bars',
        },
      ],
      launcher: { mode: 'side-panel', logo: '/logo.svg', header: 'Ask Wren' },
    }
    expect(validateLivery(full).ok).toBe(true)
  })

  it('refuses a value that is not an object', () => {
    expect(issuesOf('livery')).toEqual([{ path: '', message: 'must be an object' }])
    expect(issuesOf(null)).toEqual([{ path: '', message: 'must be an object' }])
  })

  it('reports each missing required field with its path', () => {
    expect(issuesOf({ tokens: { light: {} } })).toEqual([
      { path: '/name', message: 'is required' },
      { path: '/launcher', message: 'is required' },
      { path: '/tokens/dark', message: 'is required' },
    ])
  })

  it('refuses unknown fields, wrong types, empty strings and values out of the enums', () => {
    const value = {
      ...minimal(),
      colour: 'red',
      name: '',
      tokens: { ...minimal().tokens, radius: 'huge', light: { primary: 3 } },
      launcher: { mode: 'popup' },
      personas: [{ agent: 'a', name: 'A', indicator: 'spark' }],
    }
    expect(issuesOf(value)).toEqual([
      { path: '/colour', message: 'is not a known field' },
      { path: '/name', message: 'must have at least 1 character' },
      { path: '/tokens/light/primary', message: 'must be a string' },
      { path: '/tokens/radius', message: 'must be one of: none, small, medium, large, full' },
      { path: '/personas/0/indicator', message: 'must be one of: orb, bars, ring, waveform' },
      { path: '/launcher/mode', message: 'must be one of: bubble, side-panel, full-page, inline' },
    ])
  })

  it('refuses two personas for the same agent', () => {
    const value = {
      ...minimal(),
      personas: [
        { agent: 'a', name: 'A' },
        { agent: 'a', name: 'B' },
      ],
    }
    expect(issuesOf(value)).toEqual([
      { path: '/personas/1/agent', message: 'is the agent of an earlier persona' },
    ])
  })

  it('refuses a CSS value that can end its declaration', () => {
    const value = {
      ...minimal(),
      tokens: {
        light: { primary: 'red; } body { display: none' },
        dark: {},
        fonts: { body: 'Inter /* x */' },
      },
      personas: [{ agent: 'a', name: 'A', accent: '<b>' }],
    }
    expect(issuesOf(value)).toEqual([
      { path: '/tokens/light/primary', message: 'must not contain ; { } < > \\ or /*' },
      { path: '/tokens/fonts/body', message: 'must not contain ; { } < > \\ or /*' },
      { path: '/personas/0/accent', message: 'must not contain ; { } < > \\ or /*' },
    ])
  })

  it('refuses a URI reference with white space', () => {
    const value = { ...minimal(), launcher: { mode: 'inline', logo: 'my logo.svg' } }
    expect(issuesOf(value)).toEqual([
      { path: '/launcher/logo', message: 'must be a URI reference' },
    ])
  })
})

describe('parseLivery', () => {
  it('reads a livery from JSON text', () => {
    expect(parseLivery(JSON.stringify(minimal()))).toEqual({ ok: true, livery: minimal() })
  })

  it('reads a livery from YAML text', () => {
    const yaml = [
      'name: test',
      'tokens:',
      '  light: { primary: "#000000" }',
      '  dark:',
      '    primary: "#ffffff"',
      'launcher:',
      '  mode: bubble',
      '',
    ].join('\n')
    expect(parseLivery(yaml)).toEqual({ ok: true, livery: minimal() })
    expect(toLivery(yaml)).toEqual(minimal())
  })

  it('checks a YAML livery against the schema', () => {
    const result = parseLivery('name: test\nlauncher:\n  mode: popup\n')
    expect(result.ok ? [] : result.issues.map(issue => issue.path)).toEqual([
      '/tokens',
      '/launcher/mode',
    ])
  })

  it('reports text that does not parse', () => {
    const result = parseLivery('{ name: ')
    expect(result.ok).toBe(false)
    expect(result.ok ? [] : result.issues.map(issue => issue.path)).toEqual([''])
    expect(result.ok ? '' : result.issues[0]?.message).toMatch(/^is not valid YAML or JSON/)
  })

  it('refuses YAML text that is not one object', () => {
    expect(parseLivery('- a\n- b\n')).toEqual({
      ok: false,
      issues: [{ path: '', message: 'must be an object' }],
    })
  })
})

describe('the small schema check and Ajv', () => {
  // The browser check has no Ajv, because Ajv compiles code with `new Function` and a strict
  // CSP refuses that (ADR 0145). This test keeps the two checks the same.
  const ajv = new Ajv2020({ allErrors: true, strict: false })
  ajv.addFormat('uri-reference', /^\S*$/)
  const check = ajv.compile(liverySchema)
  const samples: [string, unknown][] = [
    ['the default livery', defaultLivery],
    ...Object.entries(exampleLiveries),
    ['a minimal livery', minimal()],
    ['no tokens', { name: 'x', launcher: { mode: 'bubble' } }],
    ['a bad mode', { ...minimal(), launcher: { mode: 'popup' } }],
    ['an unknown field', { ...minimal(), extra: true }],
    ['an empty name', { ...minimal(), name: '' }],
    ['a logo with white space', { ...minimal(), launcher: { mode: 'inline', logo: 'a b' } }],
    [
      'a persona with a bad indicator',
      { ...minimal(), personas: [{ agent: 'a', name: 'A', indicator: 'cube' }] },
    ],
  ]

  for (const [name, value] of samples) {
    it(`gives the same answer as Ajv for ${name}`, () => {
      const ours = issuesOf(value).filter(issue => !/must not contain/.test(issue.message))
      expect(ours.length === 0).toBe(check(value))
    })
  }
})

describe('toLivery', () => {
  it('gives the livery of JSON text or of an object', () => {
    expect(toLivery(JSON.stringify(minimal()))).toEqual(minimal())
    expect(toLivery(minimal())).toEqual(minimal())
  })

  it('throws InvalidLiveryError with the issues', () => {
    expect(() => toLivery({ name: 'x' })).toThrow(InvalidLiveryError)
    expect(() => toLivery({ name: 'x' })).toThrow(
      'The livery is not valid. /tokens: is required; /launcher: is required',
    )
  })
})
