import { describe, expect, it } from 'vitest'
import {
  FOREMAN_COLORS,
  WORKBENCH_TOKENS,
  contrastIssues,
  contrastRatio,
  defaultLivery,
  exampleLiveries,
  validateLivery,
} from '../src/index.ts'

describe('contrastRatio', () => {
  it('gives the WCAG contrast ratio of two hex colors', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#fff', '#fff')).toBeCloseTo(1, 5)
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it('gives null for a color that is not hex', () => {
    expect(contrastRatio('oklch(0.5 0 0)', '#ffffff')).toBeNull()
  })
})

describe('contrastIssues', () => {
  it('reports each text pair under 4.5:1, in each theme', () => {
    const issues = contrastIssues({
      ...defaultLivery,
      tokens: {
        ...defaultLivery.tokens,
        light: { ...defaultLivery.tokens.light, mutedForeground: '#aaaaaa' },
      },
    })
    expect(
      issues.map(issue => `${issue.theme} ${issue.foreground} on ${issue.background}`),
    ).toEqual(['light mutedForeground on muted', 'light mutedForeground on background'])
  })
})

describe('defaultLivery', () => {
  it('is valid, and uses a bubble launcher', () => {
    expect(validateLivery(defaultLivery).ok).toBe(true)
    expect(defaultLivery.name).toBe('foreman')
    expect(defaultLivery.launcher.mode).toBe('bubble')
  })

  it('uses the Workbench tokens', () => {
    expect(defaultLivery.tokens.light.background).toBe(WORKBENCH_TOKENS.light.bg)
    expect(defaultLivery.tokens.light.foreground).toBe(WORKBENCH_TOKENS.light.ink)
    expect(defaultLivery.tokens.light.border).toBe(WORKBENCH_TOKENS.light.line)
    expect(defaultLivery.tokens.dark.background).toBe(WORKBENCH_TOKENS.dark.bg)
    expect(defaultLivery.tokens.dark.foreground).toBe(WORKBENCH_TOKENS.dark.ink)
    expect(defaultLivery.tokens.fonts?.body).toBe(WORKBENCH_TOKENS.font)
    expect(defaultLivery.tokens.fonts?.mono).toBe(WORKBENCH_TOKENS.mono)
  })

  it('uses the blue of the Foreman gem as the primary color', () => {
    expect(FOREMAN_COLORS.light).toEqual({ primary: '#1e40af', primaryForeground: '#ffffff' })
    expect(FOREMAN_COLORS.dark).toEqual({ primary: '#93c5fd', primaryForeground: '#172554' })
  })

  it('uses the Foreman colors and an amber accent', () => {
    expect(defaultLivery.tokens.light.primary).toBe(FOREMAN_COLORS.light.primary)
    expect(defaultLivery.tokens.light.ring).toBe(FOREMAN_COLORS.amber.light)
    expect(defaultLivery.tokens.dark.ring).toBe(FOREMAN_COLORS.amber.dark)
    expect(defaultLivery.personas?.[0]?.accent).toBe(FOREMAN_COLORS.amber.accent)
  })
})

describe('exampleLiveries', () => {
  it('has one valid livery for each launcher mode', () => {
    expect(Object.keys(exampleLiveries)).toEqual(['bubble', 'side-panel', 'full-page', 'inline'])
    for (const [mode, livery] of Object.entries(exampleLiveries)) {
      expect(validateLivery(livery).ok).toBe(true)
      expect(livery.launcher.mode).toBe(mode)
    }
  })

  it('has hex colors with enough contrast for text, in light and dark', () => {
    for (const livery of [defaultLivery, ...Object.values(exampleLiveries)]) {
      expect({ livery: livery.name, issues: contrastIssues(livery) }).toEqual({
        livery: livery.name,
        issues: [],
      })
      const colors = [...Object.values(livery.tokens.light), ...Object.values(livery.tokens.dark)]
      expect(colors.every(color => /^#[0-9a-f]{6}$/.test(color))).toBe(true)
    }
  })
})
