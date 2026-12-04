// The token mapping (ADR 0039): the livery tokens become Joinery CSS custom properties. Joinery
// takes the shadcn tokens, and its `.dark` class gives the dark theme. So the light values go
// on the scope, and the dark values go on the scope inside `.dark` (or on a `.dark` scope).
import { toLivery } from './model'
import type { Livery, LiveryColors, LiveryDensity, LiveryRadius } from './model'

/** The Joinery tokens that each livery color sets. */
export const TOKEN_MAP: Readonly<Record<keyof LiveryColors, readonly string[]>> = {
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
}

const RADIUS: Readonly<Record<LiveryRadius, string>> = {
  none: '0px',
  small: '0.375rem',
  medium: '0.625rem',
  large: '1rem',
  full: '9999px',
}

// Joinery computes the radius steps on `:root`. A scope that changes `--radius` must compute
// them again, with the factors of Joinery.
const RADIUS_STEPS: Readonly<Record<string, string>> = {
  '--radius-sm': 'calc(var(--radius) * 0.6)',
  '--radius-md': 'calc(var(--radius) * 0.8)',
  '--radius-lg': 'var(--radius)',
  '--radius-xl': 'calc(var(--radius) * 1.4)',
  '--radius-2xl': 'calc(var(--radius) * 1.8)',
  '--radius-3xl': 'calc(var(--radius) * 2.2)',
  '--radius-4xl': 'calc(var(--radius) * 2.6)',
}

// Joinery has no density token. Foreman components read these two properties.
const DENSITY: Readonly<Record<LiveryDensity, { factor: string; space: string }>> = {
  compact: { factor: '0.75', space: '0.75rem' },
  comfortable: { factor: '1', space: '1rem' },
  spacious: { factor: '1.25', space: '1.25rem' },
}

const FONTS = { body: '--font-sans', heading: '--font-heading', mono: '--font-mono' } as const

/** CSS custom properties: the name (with `--`) and the value. */
export type CustomProperties = Record<string, string>

/** The custom properties of a livery: for both themes, for light and for dark. */
export interface ThemeProperties {
  base: CustomProperties
  light: CustomProperties
  dark: CustomProperties
}

function colors(values: LiveryColors): CustomProperties {
  const properties: CustomProperties = {}
  for (const [token, names] of Object.entries(TOKEN_MAP)) {
    const value = values[token as keyof LiveryColors]
    if (value === undefined) continue
    for (const name of names) properties[name] = value
  }
  return properties
}

/** The custom properties of the livery tokens. It does not check the livery. */
export function liveryProperties(livery: Livery): ThemeProperties {
  const { fonts = {}, radius, density = 'comfortable' } = livery.tokens
  const base: CustomProperties = {}
  for (const [font, name] of Object.entries(FONTS)) {
    const value = fonts[font as keyof typeof FONTS]
    if (value !== undefined) base[name] = value
  }
  if (radius !== undefined) {
    base['--radius'] = RADIUS[radius]
    Object.assign(base, RADIUS_STEPS)
  }
  base['--foreman-density'] = DENSITY[density].factor
  base['--foreman-space'] = DENSITY[density].space
  return { base, light: colors(livery.tokens.light), dark: colors(livery.tokens.dark) }
}

const declarations = (properties: CustomProperties) =>
  Object.entries(properties).map(([name, value]) => `  ${name}: ${value};`)

/**
 * A style sheet that applies the livery to the elements that `selector` finds. The dark values
 * apply inside `.dark` (the class of Joinery) or on a `.dark` scope. It throws
 * `InvalidLiveryError` when the livery is not valid, so no value can end its rule.
 */
export function liveryCss(livery: Livery, selector: string): string {
  const { base, light, dark } = liveryProperties(toLivery(livery))
  return [
    `${selector} {`,
    ...declarations(base),
    ...declarations(light),
    '  color-scheme: light;',
    '}',
    `.dark ${selector}, ${selector}.dark {`,
    ...declarations(dark),
    '  color-scheme: dark;',
    '}',
    '',
  ].join('\n')
}
