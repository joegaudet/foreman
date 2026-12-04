import { describe, expect, it } from 'vitest'
import { formatCost, formatJson, formatTokens } from '../../src/chat/format.ts'

describe('format', () => {
  it('formats a cost in US dollars, with more digits below one cent', () => {
    expect(formatCost(1.5)).toBe('$1.50')
    expect(formatCost(0.0042)).toBe('$0.0042')
    expect(formatCost(0)).toBe('$0.00')
  })

  it('formats token counts', () => {
    expect(formatTokens({ inputTokens: 1200, outputTokens: 30 })).toBe('1,200 in, 30 out')
  })

  it('formats JSON with two spaces, and a string as it is', () => {
    expect(formatJson({ a: 1 })).toBe('{\n  "a": 1\n}')
    expect(formatJson('plain')).toBe('plain')
    expect(formatJson(null)).toBe('null')
  })
})
