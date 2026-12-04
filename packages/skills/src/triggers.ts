// Helpers for the codecs that hold only glob triggers.
import type { Skill, Trigger } from './model'

/** The globs of the skill, and true when it also has triggers of other kinds. */
export function globsOf(skill: Skill): { globs: string[]; others: boolean } {
  const globs: string[] = []
  let others = false
  for (const trigger of skill.triggers ?? []) {
    if ('glob' in trigger) globs.push(trigger.glob)
    else others = true
  }
  return { globs, others }
}

/** The glob triggers of a comma list (`a/**,b/**`) or a list of strings. */
export function globTriggers(value: unknown): Trigger[] | undefined {
  const items = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : typeof value === 'string'
      ? value.split(',')
      : []
  const globs = items.map(item => item.trim()).filter(item => item !== '')
  return globs.length > 0 ? globs.map(glob => ({ glob })) : undefined
}
