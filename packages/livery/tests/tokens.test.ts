import { describe, expect, it } from 'vitest'
import { TOKEN_MAP, liveryCss, liveryProperties } from '../src/index.ts'
import type { Livery } from '../src/index.ts'

const livery = (tokens: Partial<Livery['tokens']> = {}): Livery => ({
  name: 'test',
  tokens: { light: {}, dark: {}, ...tokens },
  launcher: { mode: 'inline' },
})

describe('TOKEN_MAP', () => {
  it('maps each livery color onto Joinery tokens', () => {
    expect(TOKEN_MAP).toEqual({
      background: ['--background', '--card', '--popover', '--sidebar'],
      foreground: [
        '--foreground',
        '--card-foreground',
        '--popover-foreground',
        '--secondary-foreground',
        '--sidebar-foreground',
      ],
      primary: ['--primary', '--sidebar-primary'],
      primaryForeground: ['--primary-foreground', '--sidebar-primary-foreground'],
      muted: ['--muted', '--secondary'],
      mutedForeground: ['--muted-foreground'],
      accent: ['--accent', '--sidebar-accent'],
      accentForeground: ['--accent-foreground', '--sidebar-accent-foreground'],
      border: ['--border', '--input', '--sidebar-border'],
      ring: ['--ring', '--sidebar-ring'],
    })
  })
})

describe('liveryProperties', () => {
  it('gives the custom properties of each theme', () => {
    const properties = liveryProperties(
      livery({ light: { primary: '#111111' }, dark: { primary: '#eeeeee', ring: 'orange' } }),
    )
    expect(properties.light).toEqual({ '--primary': '#111111', '--sidebar-primary': '#111111' })
    expect(properties.dark).toEqual({
      '--primary': '#eeeeee',
      '--sidebar-primary': '#eeeeee',
      '--ring': 'orange',
      '--sidebar-ring': 'orange',
    })
  })

  it('gives the default density and no font or radius when the livery has none', () => {
    expect(liveryProperties(livery()).base).toEqual({
      '--foreman-density': '1',
      '--foreman-space': '1rem',
    })
  })

  it('maps the fonts, the radius and the density', () => {
    const base = liveryProperties(
      livery({
        fonts: { body: 'Inter, sans-serif', heading: 'Fraunces', mono: 'JetBrains Mono' },
        radius: 'large',
        density: 'compact',
      }),
    ).base
    expect(base).toEqual({
      '--font-sans': 'Inter, sans-serif',
      '--font-heading': 'Fraunces',
      '--font-mono': 'JetBrains Mono',
      '--radius': '1rem',
      '--radius-sm': 'calc(var(--radius) * 0.6)',
      '--radius-md': 'calc(var(--radius) * 0.8)',
      '--radius-lg': 'var(--radius)',
      '--radius-xl': 'calc(var(--radius) * 1.4)',
      '--radius-2xl': 'calc(var(--radius) * 1.8)',
      '--radius-3xl': 'calc(var(--radius) * 2.2)',
      '--radius-4xl': 'calc(var(--radius) * 2.6)',
      '--foreman-density': '0.75',
      '--foreman-space': '0.75rem',
    })
  })

  it('has a value for each radius and each density', () => {
    const radius = (name: NonNullable<Livery['tokens']['radius']>) =>
      liveryProperties(livery({ radius: name })).base['--radius']
    expect(['none', 'small', 'medium', 'large', 'full'].map(r => radius(r as never))).toEqual([
      '0px',
      '0.375rem',
      '0.625rem',
      '1rem',
      '9999px',
    ])
    const space = (name: NonNullable<Livery['tokens']['density']>) =>
      liveryProperties(livery({ density: name })).base['--foreman-space']
    expect(['compact', 'comfortable', 'spacious'].map(d => space(d as never))).toEqual([
      '0.75rem',
      '1rem',
      '1.25rem',
    ])
  })
})

describe('liveryCss', () => {
  it('writes a rule for the light theme and a rule for the dark theme', () => {
    const css = liveryCss(
      livery({ light: { background: '#fff' }, dark: { background: '#000' } }),
      '[data-l="1"]',
    )
    expect(css).toBe(
      [
        '[data-l="1"] {',
        '  --foreman-density: 1;',
        '  --foreman-space: 1rem;',
        '  --background: #fff;',
        '  --card: #fff;',
        '  --popover: #fff;',
        '  --sidebar: #fff;',
        '  color-scheme: light;',
        '}',
        '.dark [data-l="1"], [data-l="1"].dark {',
        '  --background: #000;',
        '  --card: #000;',
        '  --popover: #000;',
        '  --sidebar: #000;',
        '  color-scheme: dark;',
        '}',
        '',
      ].join('\n'),
    )
  })

  it('refuses a livery that is not valid', () => {
    expect(() =>
      liveryCss(livery({ light: { primary: 'red; } * { color: red' } }), '[data-l]'),
    ).toThrow('The livery is not valid.')
  })
})
