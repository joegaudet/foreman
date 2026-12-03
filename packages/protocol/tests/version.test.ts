import { describe, expect, it } from 'vitest'
import {
  MEDIA_TYPE,
  PROTOCOL_VERSION,
  SUPPORTED_VERSIONS,
  VERSION_HEADER,
  negotiateVersion,
  parseVersionHeader,
} from '../src/index.ts'

describe('version negotiation', () => {
  it('has version 1, the JSON:API media type and the version header', () => {
    expect(PROTOCOL_VERSION).toBe(1)
    expect(SUPPORTED_VERSIONS).toEqual([1])
    expect(MEDIA_TYPE).toBe('application/vnd.api+json')
    expect(VERSION_HEADER).toBe('Foreman-Version')
  })

  it('chooses the highest version that both sides support', () => {
    expect(negotiateVersion([1, 2], [1])).toBe(1)
    expect(negotiateVersion([3, 2], [1, 2, 3])).toBe(3)
  })

  it('gives null when the sides have no version in common', () => {
    expect(negotiateVersion([2], [1])).toBeNull()
    expect(negotiateVersion([], [1])).toBeNull()
  })

  it('reads the version header: one version or a list, and refuses other text', () => {
    expect(parseVersionHeader('1')).toEqual([1])
    expect(parseVersionHeader('2, 1')).toEqual([2, 1])
    expect(parseVersionHeader(undefined)).toEqual([PROTOCOL_VERSION])
    expect(parseVersionHeader('one')).toBeNull()
    expect(parseVersionHeader('1,,2')).toBeNull()
    expect(parseVersionHeader('0')).toBeNull()
  })
})
