import { describe, expect, it } from 'vitest'
import { placeholder } from '@foreman-ts/evals'

describe('@foreman-ts/evals', () => {
  it('loads', () => {
    expect(placeholder).toBe(true)
  })
})
