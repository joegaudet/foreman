import { describe, expect, it } from 'vitest'
import { formAnswers, formSpec, toSpec } from '../../src/chat/spec.ts'

describe('toSpec', () => {
  it('accepts a spec of a ui part, and adds an empty state', () => {
    const spec = toSpec({
      root: 'main',
      elements: { main: { type: 'Badge', props: { text: 'Ready' } } },
    })
    expect(spec).toEqual({
      root: 'main',
      elements: { main: { type: 'Badge', props: { text: 'Ready' } } },
      state: {},
    })
  })

  it('refuses a value that is not a spec', () => {
    expect(toSpec({ root: 1, elements: {} })).toBeNull()
    expect(toSpec({ root: 'main', elements: { main: { props: {} } } })).toBeNull()
    expect(toSpec({ root: 'main' })).toBeNull()
  })
})

describe('formSpec', () => {
  it('makes a Formwright form with a required field for each name, bound to the answers', () => {
    const spec = formSpec(['Version', 'a.b'])
    expect(spec.root).toBe('form')
    expect(spec.elements['form']).toEqual({
      type: 'Form',
      props: { submitLabel: 'Submit', model: { $bind: '/answers' } },
      children: ['field-0', 'field-1'],
      on: { submit: { action: 'answer', params: { answers: { $state: '/answers' } } } },
    })
    // A name can have a dot, so the path of each field is its place, not its name.
    expect(spec.elements['field-1']).toEqual({
      type: 'Field',
      props: { for: 'f1', label: 'a.b', required: true },
    })
    expect(spec.state).toEqual({ answers: { f0: '', f1: '' } })
  })

  it('reads the answers from the state, by name, as text', () => {
    expect(formAnswers(['Version', 'Notes'], { answers: { f0: '1.2', f1: 4 } })).toEqual({
      Version: '1.2',
      Notes: '',
    })
    expect(formAnswers(['Version'], {})).toEqual({ Version: '' })
  })
})
