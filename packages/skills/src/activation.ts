// Skill activation (ADR 0007, ADR 0022): progressive disclosure through the `load_skill`
// tool, user toggles, triggers (glob, route, keyword, agent) and admin pinning.
import type { JsonObject, ProviderTool } from '@foreman-ts/protocol'
import { matchGlob } from './glob'
import type { Skill, Trigger } from './model'

/** What the session does now. A trigger matches against it. */
export interface ActivationContext {
  /** The relative paths of the files that the turn uses. */
  files?: string[]
  /** The current route: an Ember route name (`admin.users`) or a URL path (`/admin/users`). */
  route?: string
  /** The text of the user message. */
  message?: string
  /** The id of the agent that answers. */
  agent?: string
}

/** The choices of the user and of the admin. */
export interface ActivationSettings {
  /** The user toggles, by skill name. `false` turns a skill off; `true` turns it on. */
  toggles?: Record<string, boolean>
  /** The names of the skills that an admin pinned. */
  pinned?: string[]
  /** The state of a skill that the user did not toggle. The default is true (on). */
  defaultOn?: boolean
}

/**
 * - `pinned`: an admin pinned the skill. Its full text is in the prompt. The user cannot turn
 *   it off.
 * - `triggered`: a trigger matched. Its full text is in the prompt.
 * - `available`: the prompt has only its name and description. The agent loads it with
 *   `load_skill`.
 * - `off`: the user turned it off. The agent does not see it.
 */
export type SkillState = 'pinned' | 'triggered' | 'available' | 'off'

export interface SkillActivation {
  skill: Skill
  state: SkillState
  /** The trigger that matched, when the state is `triggered`. */
  trigger?: Trigger
}

/** The name of the progressive disclosure tool. */
export const LOAD_SKILL_TOOL = 'load_skill'

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchRoute(trigger: string, route: string): boolean {
  if (trigger === route) return true
  const separator = trigger.startsWith('/') ? '/' : '.'
  const prefix = trigger.endsWith(separator) ? trigger : `${trigger}${separator}`
  return route.startsWith(prefix)
}

function matchKeyword(keyword: string, message: string): boolean {
  const word = /[\p{L}\p{N}_]/u
  const before = word.test(keyword.charAt(0)) ? '(?<![\\p{L}\\p{N}_])' : ''
  const after = word.test(keyword.charAt(keyword.length - 1)) ? '(?![\\p{L}\\p{N}_])' : ''
  return new RegExp(`${before}${escapeRegExp(keyword)}${after}`, 'iu').test(message)
}

/** True when the trigger matches the context. */
export function matchTrigger(trigger: Trigger, context: ActivationContext): boolean {
  if ('glob' in trigger) return (context.files ?? []).some(file => matchGlob(trigger.glob, file))
  if ('route' in trigger)
    return context.route !== undefined && matchRoute(trigger.route, context.route)
  if ('keyword' in trigger) {
    return context.message !== undefined && matchKeyword(trigger.keyword, context.message)
  }
  return context.agent === trigger.agent
}

/**
 * Gives the state of each skill, in name order. A pin wins over a toggle, and a toggle wins
 * over a trigger.
 */
export function activateSkills(
  skills: readonly Skill[],
  context: ActivationContext = {},
  settings: ActivationSettings = {},
): SkillActivation[] {
  const pinned = new Set(settings.pinned ?? [])
  const sorted = [...skills].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return sorted.map(skill => {
    if (skill.pinned === true || pinned.has(skill.name)) return { skill, state: 'pinned' }
    const on = settings.toggles?.[skill.name] ?? settings.defaultOn ?? true
    if (!on) return { skill, state: 'off' }
    const trigger = (skill.triggers ?? []).find(item => matchTrigger(item, context))
    if (trigger) return { skill, state: 'triggered', trigger }
    return { skill, state: 'available' }
  })
}

/**
 * The skill index of the prompt: the name and the description of each skill that is on. It
 * does not change when a trigger matches, so the cached prefix of the prompt stays the same.
 */
export function skillIndex(activations: readonly SkillActivation[]): string {
  const on = activations.filter(activation => activation.state !== 'off')
  if (on.length === 0) return ''
  return [
    `Skills: call ${LOAD_SKILL_TOOL} with the name of a skill to read its instructions.`,
    ...on.map(({ skill }) => `- ${skill.name}: ${skill.description}`),
  ].join('\n')
}

function skillText(skill: Skill): string {
  return `<skill name="${skill.name}">\n${skill.body}\n</skill>`
}

/** The full text of the pinned and the triggered skills. */
export function activeSkillsText(activations: readonly SkillActivation[]): string {
  return activations
    .filter(activation => activation.state === 'pinned' || activation.state === 'triggered')
    .map(activation => skillText(activation.skill))
    .join('\n\n')
}

/** The definition of the `load_skill` tool. */
export function loadSkillTool(): ProviderTool {
  return {
    name: LOAD_SKILL_TOOL,
    description:
      'Read the instructions of a skill from the skill index, or one file of its folder. Read a skill before you do a task that it describes.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'The name of the skill.' },
        file: {
          type: 'string',
          description: 'A file of the skill folder. Leave it out to read the skill itself.',
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
  }
}

export type LoadSkillResult = { ok: true; text: string } | { ok: false; error: string }

/** Runs a `load_skill` call. It gives only the skills that are on. */
export function loadSkill(activations: readonly SkillActivation[], args: unknown): LoadSkillResult {
  if (typeof args !== 'object' || args === null) {
    return { ok: false, error: 'The arguments must be an object with "name".' }
  }
  const { name, file } = args as { name?: unknown; file?: unknown }
  if (typeof name !== 'string') return { ok: false, error: '"name" must be a string.' }
  const found = activations.find(a => a.skill.name === name && a.state !== 'off')
  if (!found) return { ok: false, error: `No skill has the name "${name}".` }
  const files = found.skill.files ?? {}
  if (file !== undefined) {
    const text = typeof file === 'string' ? files[file] : undefined
    if (text === undefined) {
      return { ok: false, error: `The skill "${name}" has no file "${String(file)}".` }
    }
    return { ok: true, text }
  }
  const paths = Object.keys(files).sort()
  const list =
    paths.length > 0
      ? `\n\nFiles: ${paths.join(', ')}. Call ${LOAD_SKILL_TOOL} with "file" to read one.`
      : ''
  return { ok: true, text: `${skillText(found.skill)}${list}` }
}

/**
 * The `load_skill` tool with its `run`, for the tools of an agent. It has the shape of a
 * `Tool` of `@foreman-ts/core`. A skill that is off or unknown throws, so the model gets an
 * error result. Give a function to read the activations of the session at each call.
 */
export function loadSkillRunner(
  activations: readonly SkillActivation[] | (() => readonly SkillActivation[]),
): ProviderTool & { run(args: JsonObject): string } {
  return {
    ...loadSkillTool(),
    run(args) {
      const result = loadSkill(
        typeof activations === 'function' ? activations() : activations,
        args,
      )
      if (!result.ok) throw new Error(result.error)
      return result.text
    },
  }
}
