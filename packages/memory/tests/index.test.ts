import { describe, expect, it } from 'vitest'
import { placeholder } from '@foreman-ts/memory'

describe('@foreman-ts/memory', () => {
  it('loads', () => {
    expect(placeholder).toBe(true)
  })
})
