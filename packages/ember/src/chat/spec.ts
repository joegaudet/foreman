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

/** The path of a field in the model of a form: its place, because a name can have a dot. */
const pathOf = (index: number) => `f${index}`

/**
 * The form of a `form` step: a Formwright `Form` with a required `Field` for each name
 * (`@ember-marquetry/formwright`, ADR 0147). A valid submit writes the model to `/answers`, then
 * starts the action `answer` with the answers.
 */
export function formSpec(fields: readonly string[]): Spec {
  const elements: Record<string, SpecElement> = {
    form: {
      type: 'Form',
      props: { submitLabel: 'Submit', model: { $bind: '/answers' } },
      children: fields.map((_, i) => `field-${i}`),
      on: { submit: { action: 'answer', params: { answers: { $state: '/answers' } } } },
    },
  }
  fields.forEach((field, i) => {
    elements[`field-${i}`] = {
      type: 'Field',
      props: { for: pathOf(i), label: field, required: true },
    }
  })
  return {
    root: 'form',
    elements,
    state: { answers: Object.fromEntries(fields.map((_, i) => [pathOf(i), ''])) },
  }
}

/** The answers of a form by name, from the state of the renderer. A value that is not text is empty. */
export function formAnswers(
  fields: readonly string[],
  state: Record<string, unknown>,
): Record<string, string> {
  const answers = isObject(state['answers']) ? state['answers'] : {}
  return Object.fromEntries(
    fields.map((field, i) => {
      const value = answers[pathOf(i)]
      return [field, typeof value === 'string' ? value : '']
    }),
  )
}
