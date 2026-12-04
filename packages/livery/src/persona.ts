// Personas: the name, avatar, accent, greeting, voice and indicator preset of each agent.
import type { CustomProperties } from './tokens'
import type { IndicatorPreset, Livery, LiveryPersona } from './model'

/**
 * The persona of an agent, with each default filled in. `Turn` and the speech indicator take
 * it. `avatar`, `greeting` and `voice` are absent when the livery does not give them.
 */
export interface Persona {
  /** The id of the agent. */
  agent: string
  name: string
  /** One or two letters from the name, for an avatar with no image. */
  initials: string
  avatar?: string
  /** A CSS color. */
  accent: string
  greeting?: string
  voice?: string
  indicator: IndicatorPreset
}

/** The accent of a persona that has none: the primary color of the theme. */
export const DEFAULT_ACCENT = 'var(--primary)'

/** The indicator preset of a persona that has none. */
export const DEFAULT_INDICATOR: IndicatorPreset = 'orb'

/** One or two capital letters: the first letter of the first two words of the name. */
function initialsOf(name: string): string {
  const words = name.split(/[\s_-]+/).filter(word => word !== '')
  return words
    .slice(0, 2)
    .map(word => word.charAt(0).toUpperCase())
    .join('')
}

function complete(persona: LiveryPersona): Persona {
  const { agent, name, avatar, accent, greeting, voice, indicator } = persona
  return {
    agent,
    name,
    initials: initialsOf(name),
    ...(avatar === undefined ? {} : { avatar }),
    accent: accent ?? DEFAULT_ACCENT,
    ...(greeting === undefined ? {} : { greeting }),
    ...(voice === undefined ? {} : { voice }),
    indicator: indicator ?? DEFAULT_INDICATOR,
  }
}

/**
 * The persona of `agent` in the livery. When the livery has no persona for the agent, the
 * persona has the agent id as its name and the defaults.
 */
export function resolvePersona(livery: Livery, agent: string): Persona {
  const persona = livery.personas?.find(candidate => candidate.agent === agent)
  return complete(persona ?? { agent, name: agent })
}

/** Each persona of the livery, in the order of the file. */
export function resolvePersonas(livery: Livery): Persona[] {
  return (livery.personas ?? []).map(complete)
}

/**
 * The custom properties of a persona: its accent, and the colors of the speech indicator
 * (ADR 0005). The indicator draws with the accent on a track of the muted color.
 */
export function personaProperties(persona: Persona): CustomProperties {
  return {
    '--foreman-accent': persona.accent,
    '--foreman-indicator-color': persona.accent,
    '--foreman-indicator-track': 'var(--muted)',
  }
}
