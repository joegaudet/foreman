import { describe, expect, it } from 'vitest'
import { Budget, costOf } from '../src/index.ts'

describe('costOf', () => {
  it('prices new input, cache reads, cache writes and output per million tokens', () => {
    const price = { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 }
    const usage = {
      inputTokens: 1_000_000,
      cacheReadTokens: 500_000,
      cacheWriteTokens: 100_000,
      outputTokens: 200_000,
    }
    // 400k new input, 500k read, 100k written, 200k out.
    expect(costOf(price, usage)).toBeCloseTo(1.2 + 0.15 + 0.375 + 3, 10)
  })

  it('prices the cache as input when the price has no cache rates', () => {
    expect(
      costOf({ input: 1, output: 2 }, { inputTokens: 10, outputTokens: 0, cacheReadTokens: 4 }),
    ).toBeCloseTo(10 / 1e6, 12)
  })
})

describe('Budget', () => {
  it('adds usage and steps, and has no limit by default', () => {
    const budget = new Budget()
    budget.addStep()
    budget.addUsage({ inputTokens: 10, outputTokens: 5, cacheReadTokens: 2 }, 0.01)
    expect(budget.used).toEqual({
      inputTokens: 10,
      outputTokens: 5,
      cacheReadTokens: 2,
      cacheWriteTokens: 0,
      costUsd: 0.01,
      steps: 1,
    })
    expect(budget.check()).toBeNull()
  })

  it('names the first limit that the usage reaches', () => {
    const budget = new Budget({ maxInputTokens: 100, maxOutputTokens: 50, maxCostUsd: 1 })
    budget.addUsage({ inputTokens: 99, outputTokens: 0 }, 0)
    expect(budget.check()).toBeNull()
    budget.addUsage({ inputTokens: 1, outputTokens: 0 }, 0)
    expect(budget.check()).toBe('maxInputTokens')
    const out = new Budget({ maxOutputTokens: 50 })
    out.addUsage({ inputTokens: 0, outputTokens: 50 }, 0)
    expect(out.check()).toBe('maxOutputTokens')
    const cost = new Budget({ maxCostUsd: 0.5 })
    cost.addUsage({ inputTokens: 0, outputTokens: 0 }, 0.5)
    expect(cost.check()).toBe('maxCostUsd')
  })

  it('stops a new step when the steps reach the limit', () => {
    const budget = new Budget({ maxSteps: 2 })
    budget.addStep()
    expect(budget.check()).toBeNull()
    budget.addStep()
    expect(budget.check()).toBe('maxSteps')
  })

  it('starts from the usage of a budget resource, and ignores null limits', () => {
    const budget = new Budget({
      scope: 'user',
      maxInputTokens: null,
      maxOutputTokens: null,
      maxCostUsd: 2,
      maxSteps: null,
      timeoutMs: 1000,
      used: {
        inputTokens: 5,
        outputTokens: 5,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 2,
        steps: 3,
      },
    })
    expect(budget.scope).toBe('user')
    expect(budget.timeoutMs).toBe(1000)
    expect(budget.check()).toBe('maxCostUsd')
  })
})
