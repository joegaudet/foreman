import { describe, expect, it } from 'vitest'
import { placeholder } from '@foreman-ts/authz-benchdog'

describe('@foreman-ts/authz-benchdog', () => {
  it('loads', () => {
    expect(placeholder).toBe(true)
  })
})
