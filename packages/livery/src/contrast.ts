// The contrast of the text colors of a livery (WCAG 2). It reads hex colors only. It cannot
// compute other CSS colors without a browser, so it skips them.
import type { Livery, LiveryColors } from './model'

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

function channels(hex: string): [number, number, number] {
  const digits = hex.length === 4 ? [...hex.slice(1)].map(d => d + d).join('') : hex.slice(1)
  return [0, 2, 4].map(start => parseInt(digits.slice(start, start + 2), 16) / 255) as [
    number,
    number,
    number,
  ]
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map(c =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
}

/** The WCAG contrast ratio of two hex colors (1 to 21), or null when one is not hex. */
export function contrastRatio(a: string, b: string): number | null {
  if (!HEX.test(a) || !HEX.test(b)) return null
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

/** The minimum contrast of normal text (WCAG AA). */
export const MIN_CONTRAST = 4.5

/** The pairs of text color and background color that Joinery shows. */
export const TEXT_PAIRS: readonly (readonly [keyof LiveryColors, keyof LiveryColors])[] = [
  ['foreground', 'background'],
  ['primaryForeground', 'primary'],
  ['mutedForeground', 'muted'],
  ['mutedForeground', 'background'],
  ['accentForeground', 'accent'],
]

/** A text pair of a livery with too little contrast. */
export interface ContrastIssue {
  theme: 'light' | 'dark'
  foreground: keyof LiveryColors
  background: keyof LiveryColors
  ratio: number
}

/** Each text pair under 4.5:1, in the light theme and then in the dark theme. */
export function contrastIssues(livery: Livery): ContrastIssue[] {
  const issues: ContrastIssue[] = []
  for (const theme of ['light', 'dark'] as const) {
    const colors = livery.tokens[theme]
    for (const [foreground, background] of TEXT_PAIRS) {
      const text = colors[foreground]
      const back = colors[background]
      if (text === undefined || back === undefined) continue
      const ratio = contrastRatio(text, back)
      if (ratio !== null && ratio < MIN_CONTRAST) {
        issues.push({ theme, foreground, background, ratio })
      }
    }
  }
  return issues
}
