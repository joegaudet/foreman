import { describe, expect, it } from 'vitest'
import { DEFAULT_ACCENT, personaProperties, resolvePersona, resolvePersonas } from '../src/index.ts'
import type { Livery, Persona } from '../src/index.ts'

const livery: Livery = {
  name: 'test',
  tokens: { light: {}, dark: {} },
  personas: [
    {
      agent: 'writer',
      name: 'Wren Ashdown',
      avatar: '/wren.png',
      accent: '#b45309',
      greeting: 'What do you want to write?',
      voice: 'alloy',
      indicator: 'waveform',
    },
    { agent: 'critic', name: 'cass' },
  ],
  launcher: { mode: 'bubble' },
}

describe('resolvePersona', () => {
  it('gives the persona of the agent, with its initials', () => {
    expect(resolvePersona(livery, 'writer')).toEqual({
      agent: 'writer',
      name: 'Wren Ashdown',
      initials: 'WA',
      avatar: '/wren.png',
      accent: '#b45309',
      greeting: 'What do you want to write?',
      voice: 'alloy',
      indicator: 'waveform',
    } satisfies Persona)
  })

  it('fills the fields that the persona does not give', () => {
    expect(resolvePersona(livery, 'critic')).toEqual({
      agent: 'critic',
      name: 'cass',
      initials: 'C',
      accent: DEFAULT_ACCENT,
      indicator: 'orb',
    })
  })

  it('makes a persona from the agent id when the livery has none for it', () => {
    expect(resolvePersona(livery, 'research-bot')).toEqual({
      agent: 'research-bot',
      name: 'research-bot',
      initials: 'RB',
      accent: DEFAULT_ACCENT,
      indicator: 'orb',
    })
    expect(resolvePersona({ ...livery, personas: undefined }, 'x').name).toBe('x')
  })

  it('gives an accent that follows the theme by default', () => {
    expect(DEFAULT_ACCENT).toBe('var(--primary)')
  })
})

describe('resolvePersonas', () => {
  it('gives each persona of the livery, in order', () => {
    expect(resolvePersonas(livery).map(persona => persona.agent)).toEqual(['writer', 'critic'])
    expect(resolvePersonas({ ...livery, personas: undefined })).toEqual([])
  })
})

describe('personaProperties', () => {
  it('gives the custom properties of the accent and of the speech indicator', () => {
    expect(personaProperties(resolvePersona(livery, 'writer'))).toEqual({
      '--foreman-accent': '#b45309',
      '--foreman-indicator-color': '#b45309',
      '--foreman-indicator-track': 'var(--muted)',
    })
  })
})
