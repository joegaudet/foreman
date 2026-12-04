import { expect, it } from 'vitest'
import { PACKAGE_NAME } from '../src/index'

it('has the package name', () => {
  expect(PACKAGE_NAME).toBe('@foreman-ts/provider-webllm')
})
