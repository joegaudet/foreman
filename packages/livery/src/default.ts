// The default livery (ADR 0040): the Workbench tokens (the `ember-workbench/site.css` of the
// site repo) and the Foreman colors. The gem is a clipboard with an amber check mark on a blue
// tile, so the blue of the gem is the primary color and amber is the accent.
import type { Livery } from './model'

/** The tokens of the Ember Workbench site, light and dark, and its fonts. */
export const WORKBENCH_TOKENS = {
  light: {
    bg: '#f8fafc',
    surface: '#ffffff',
    ink: '#0f172a',
    muted: '#475569',
    line: '#e2e8f0',
  },
  dark: {
    bg: '#0b0b14',
    surface: '#12121f',
    ink: '#f1f5f9',
    muted: '#a3aec2',
    line: '#262637',
  },
  font: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const

/**
 * The Foreman colors: the blue of the gem tile (the `--foreman` tint of the Workbench page),
 * and the amber of the check mark (the amber of the Workbench gems). The gem spec is in
 * `ember-workbench/_src/gems/build.mjs` of the site repo. If its colors change, change them here.
 */
export const FOREMAN_COLORS = {
  light: { primary: '#1e40af', primaryForeground: '#ffffff' },
  dark: { primary: '#93c5fd', primaryForeground: '#172554' },
  amber: {
    /** The persona accent and the ring in the light theme. */
    accent: '#d97706',
    light: '#d97706',
    dark: '#fbbf24',
    /** The soft amber of hover and selection. */
    softLight: '#fef3c7',
    softLightText: '#78350f',
    softDark: '#451a03',
    softDarkText: '#fde68a',
  },
} as const

const { light, dark } = WORKBENCH_TOKENS
const amber = FOREMAN_COLORS.amber

/** The default livery of Foreman. */
export const defaultLivery: Livery = {
  name: 'foreman',
  tokens: {
    light: {
      background: light.bg,
      foreground: light.ink,
      primary: FOREMAN_COLORS.light.primary,
      primaryForeground: FOREMAN_COLORS.light.primaryForeground,
      muted: '#f1f5f9',
      mutedForeground: light.muted,
      accent: amber.softLight,
      accentForeground: amber.softLightText,
      border: light.line,
      ring: amber.light,
    },
    dark: {
      background: dark.bg,
      foreground: dark.ink,
      primary: FOREMAN_COLORS.dark.primary,
      primaryForeground: FOREMAN_COLORS.dark.primaryForeground,
      muted: '#1c1c2b',
      mutedForeground: dark.muted,
      accent: amber.softDark,
      accentForeground: amber.softDarkText,
      border: dark.line,
      ring: amber.dark,
    },
    fonts: {
      body: WORKBENCH_TOKENS.font,
      heading: WORKBENCH_TOKENS.font,
      mono: WORKBENCH_TOKENS.mono,
    },
    radius: 'large',
    density: 'comfortable',
  },
  personas: [
    {
      agent: 'foreman',
      name: 'Foreman',
      accent: amber.accent,
      greeting: 'Hello. Tell me what to do, and I will plan the work.',
      indicator: 'orb',
    },
  ],
  launcher: { mode: 'bubble', header: 'Foreman' },
}
