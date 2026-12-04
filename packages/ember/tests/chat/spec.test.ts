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
  it('makes an input for each field, bound to the state of the answers', () => {
    const spec = formSpec(['Version', 'a/b'])
    expect(spec.root).toBe('form')
    expect(spec.elements['form']).toEqual({
      type: 'Stack',
      props: { gap: 3 },
      children: ['field-0', 'field-1'],
    })
    expect(spec.elements['field-1']).toEqual({
      type: 'Input',
      props: { label: 'a/b', value: { $bind: '/answers/a~1b' } },
    })
    expect(spec.state).toEqual({ answers: { Version: '', 'a/b': '' } })
  })

  it('reads the answers from the state, as text', () => {
    expect(formAnswers(['Version', 'Notes'], { answers: { Version: '1.2', Notes: 4 } })).toEqual({
      Version: '1.2',
      Notes: '',
    })
    expect(formAnswers(['Version'], {})).toEqual({ Version: '' })
  })
})
