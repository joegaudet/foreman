// The livery model (ADR 0006): the types of a livery file, and the checks against the livery
// JSON Schema. The schema is in @foreman-ts/protocol (ADR 0013). This package re-exports it.
import { INDICATOR_PRESETS, LAUNCHER_MODES, liverySchema } from '@foreman-ts/protocol'
import { parse as parseYaml } from 'yaml'
import { checkSchema } from './schema-check'
import type { Issue } from './schema-check'

export { INDICATOR_PRESETS, LAUNCHER_MODES, liverySchema }
export { SCHEMA_KEYWORDS } from './schema-check'

/** A preset of the speech indicator (ADR 0005). */
export type IndicatorPreset = (typeof INDICATOR_PRESETS)[number]

/** How the launcher shows the chat: bubble, side panel, full page or inline. */
export type LauncherMode = (typeof LAUNCHER_MODES)[number]

export type LiveryRadius = 'none' | 'small' | 'medium' | 'large' | 'full'
export type LiveryDensity = 'compact' | 'comfortable' | 'spacious'

/** The colors of one theme. Each value is a CSS color. */
export interface LiveryColors {
  background?: string
  foreground?: string
  primary?: string
  primaryForeground?: string
  muted?: string
  mutedForeground?: string
  accent?: string
  accentForeground?: string
  border?: string
  ring?: string
}

/** The font families. Each value is a CSS `font-family` list. */
export interface LiveryFonts {
  body?: string
  heading?: string
  mono?: string
}

/** The values for the Joinery tokens. */
export interface LiveryTokens {
  light: LiveryColors
  dark: LiveryColors
  fonts?: LiveryFonts
  radius?: LiveryRadius
  density?: LiveryDensity
}

/** The persona of one agent, as the livery file gives it. */
export interface LiveryPersona {
  /** The id of the agent. */
  agent: string
  name: string
  avatar?: string
  accent?: string
  greeting?: string
  /** The name of a voice of the TTS adapter. */
  voice?: string
  indicator?: IndicatorPreset
}

/** The launcher shell: its mode, its logo and its header text. */
export interface LauncherOptions {
  mode: LauncherMode
  logo?: string
  header?: string
}

/** A livery file. The livery JSON Schema checks it. */
export interface Livery {
  $schema?: string
  name: string
  tokens: LiveryTokens
  personas?: LiveryPersona[]
  launcher: LauncherOptions
}

// The types and the schema have the same fields. A change to one without the other is a
// type error here.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const sameFields: Same<keyof Livery, keyof typeof liverySchema.properties> = true
const sameTokens: Same<keyof LiveryTokens, keyof typeof liverySchema.properties.tokens.properties> =
  true
const sameLauncher: Same<
  keyof LauncherOptions,
  keyof typeof liverySchema.properties.launcher.properties
> = true
const samePersona: Same<
  keyof LiveryPersona,
  keyof typeof liverySchema.properties.personas.items.properties
> = true
export const _sameShape = [sameFields, sameTokens, sameLauncher, samePersona]

/** One problem of a livery: a JSON pointer to the value, and what is wrong with it. */
export type LiveryIssue = Issue

export type LiveryValidation = { ok: true; livery: Livery } | { ok: false; issues: LiveryIssue[] }

/** A value is not a valid livery. */
export class InvalidLiveryError extends Error {
  readonly issues: LiveryIssue[]

  constructor(issues: LiveryIssue[]) {
    const list = issues.map(issue => `${issue.path || '/'}: ${issue.message}`).join('; ')
    super(`The livery is not valid. ${list}`)
    this.name = 'InvalidLiveryError'
    this.issues = issues
  }
}

// A CSS value goes into a style sheet (see tokens.ts). These characters can end the
// declaration or the rule, or start a comment, so a livery must not have them.
const UNSAFE_CSS = /[;{}<>\\]|\/\*/
const UNSAFE_MESSAGE = 'must not contain ; { } < > \\ or /*'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The checks that the JSON Schema cannot do: safe CSS values and one persona per agent. */
function extraIssues(value: Record<string, unknown>): LiveryIssue[] {
  const issues: LiveryIssue[] = []
  const css = (path: string, candidate: unknown) => {
    if (typeof candidate === 'string' && UNSAFE_CSS.test(candidate)) {
      issues.push({ path, message: UNSAFE_MESSAGE })
    }
  }
  const tokens = value['tokens']
  if (isRecord(tokens)) {
    for (const group of ['light', 'dark', 'fonts']) {
      const values = tokens[group]
      if (!isRecord(values)) continue
      for (const [key, candidate] of Object.entries(values)) {
        css(`/tokens/${group}/${key}`, candidate)
      }
    }
  }
  const personas = value['personas']
  if (Array.isArray(personas)) {
    const agents = new Set<unknown>()
    personas.forEach((persona: unknown, index) => {
      if (!isRecord(persona)) return
      css(`/personas/${index}/accent`, persona['accent'])
      if (agents.has(persona['agent'])) {
        issues.push({
          path: `/personas/${index}/agent`,
          message: 'is the agent of an earlier persona',
        })
      }
      agents.add(persona['agent'])
    })
  }
  return issues
}

/** Checks a value against the livery JSON Schema and the extra rules. It does not change it. */
export function validateLivery(value: unknown): LiveryValidation {
  if (!isRecord(value)) return { ok: false, issues: [{ path: '', message: 'must be an object' }] }
  const issues = [...checkSchema(liverySchema, value), ...extraIssues(value)]
  return issues.length === 0
    ? { ok: true, livery: value as unknown as Livery }
    : { ok: false, issues }
}

/**
 * Reads a livery from YAML or JSON text and checks it. JSON is YAML 1.2, so one parser reads
 * both (ADR 0145).
 */
export function parseLivery(text: string): LiveryValidation {
  let value: unknown
  try {
    value = parseYaml(text)
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error)
    return { ok: false, issues: [{ path: '', message: `is not valid YAML or JSON: ${reason}` }] }
  }
  return validateLivery(value)
}

/** The livery of YAML or JSON text, or of a value. It throws `InvalidLiveryError` when it is not valid. */
export function toLivery(input: unknown): Livery {
  const result = typeof input === 'string' ? parseLivery(input) : validateLivery(input)
  if (!result.ok) throw new InvalidLiveryError(result.issues)
  return result.livery
}
