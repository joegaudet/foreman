// The Marquetry specs of the chat: the spec of a gen-UI part, and the form of a human step.
import type { Spec, SpecElement } from '@ember-marquetry/core'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isElement = (value: unknown): value is SpecElement =>
  isObject(value) && typeof value['type'] === 'string'

/**
 * The spec of a gen-UI part, or null when the value is not a spec. The Marquetry renderer and
 * its catalog check each element and each prop again when they render.
 */
export function toSpec(value: Record<string, unknown>): Spec | null {
  const { root, elements, state } = value
  if (!(typeof root === 'string' || root === null) || !isObject(elements)) return null
  const checked: Record<string, SpecElement> = {}
  for (const [id, element] of Object.entries(elements)) {
    if (!isElement(element)) return null
    checked[id] = element
  }
  return { root, elements: checked, state: isObject(state) ? state : {} }
}

/** A JSON pointer token (RFC 6901): `~` is `~0` and `/` is `~1`. */
const token = (name: string) => name.replaceAll('~', '~0').replaceAll('/', '~1')

/** The form of a `form` step: one Joinery input for each field, in the Marquetry catalog. */
export function formSpec(fields: readonly string[]): Spec {
  const elements: Record<string, SpecElement> = {
    form: { type: 'Stack', props: { gap: 3 }, children: fields.map((_, i) => `field-${i}`) },
  }
  fields.forEach((field, i) => {
    elements[`field-${i}`] = {
      type: 'Input',
      props: { label: field, value: { $bind: `/answers/${token(field)}` } },
    }
  })
  return {
    root: 'form',
    elements,
    state: { answers: Object.fromEntries(fields.map(field => [field, ''])) },
  }
}

/** The answers of a form, from the state of the renderer. A value that is not text is empty. */
export function formAnswers(
  fields: readonly string[],
  state: Record<string, unknown>,
): Record<string, string> {
  const answers = isObject(state['answers']) ? state['answers'] : {}
  return Object.fromEntries(
    fields.map(field => {
      const value = answers[field]
      return [field, typeof value === 'string' ? value : '']
    }),
  )
}
