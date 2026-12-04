// Budgets and limits (ADR 0009): token and cost budgets for a scope (a session or a user), a
// maximum number of steps, and a timeout. The turn runner checks each budget before each step.
import type { Usage } from '@foreman-ts/protocol'

/**
 * The token counts of one request. `inputTokens` is all the input of the request: it includes
 * the tokens read from the cache and the tokens written to the cache. Each provider uses this
 * rule (ADR 0015).
 */
export interface TokenUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
}

/** The price of a model in US dollars for one million tokens. */
export interface ModelPrice {
  input: number
  output: number
  /** The price of a token read from the cache. Without it, the input price applies. */
  cacheRead?: number
  /** The price of a token written to the cache. Without it, the input price applies. */
  cacheWrite?: number
}

/** The cost of a request in US dollars. */
export function costOf(price: ModelPrice, usage: TokenUsage): number {
  const read = usage.cacheReadTokens ?? 0
  const write = usage.cacheWriteTokens ?? 0
  const fresh = Math.max(0, usage.inputTokens - read - write)
  return (
    (fresh * price.input +
      read * (price.cacheRead ?? price.input) +
      write * (price.cacheWrite ?? price.input) +
      usage.outputTokens * price.output) /
    1_000_000
  )
}

/** What a budget used: the tokens, the cost and the steps. */
export type BudgetUsage = Usage & { costUsd: number; steps: number }

/** The limits of a budget. A null or a missing limit is no limit. */
export interface BudgetLimits {
  scope?: string
  maxInputTokens?: number | null
  maxOutputTokens?: number | null
  maxCostUsd?: number | null
  maxSteps?: number | null
  timeoutMs?: number | null
  /** The usage before this run, for example from the budget resource. */
  used?: BudgetUsage
}

/** The name of a limit that a budget reached. */
export type BudgetLimit = 'maxInputTokens' | 'maxOutputTokens' | 'maxCostUsd' | 'maxSteps'

export class Budget {
  readonly scope: string
  readonly limits: Readonly<BudgetLimits>
  used: BudgetUsage

  constructor(limits: BudgetLimits = {}) {
    this.scope = limits.scope ?? 'session'
    this.limits = limits
    this.used = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0,
      steps: 0,
      ...limits.used,
    }
  }

  get timeoutMs(): number | null {
    return this.limits.timeoutMs ?? null
  }

  addUsage(usage: TokenUsage, costUsd: number): void {
    const used = this.used
    this.used = {
      ...used,
      inputTokens: used.inputTokens + usage.inputTokens,
      outputTokens: used.outputTokens + usage.outputTokens,
      cacheReadTokens: used.cacheReadTokens + (usage.cacheReadTokens ?? 0),
      cacheWriteTokens: used.cacheWriteTokens + (usage.cacheWriteTokens ?? 0),
      costUsd: used.costUsd + costUsd,
    }
  }

  addStep(): void {
    this.used = { ...this.used, steps: this.used.steps + 1 }
  }

  /** The first limit that the usage reached, or null. A run makes no new step after it. */
  check(): BudgetLimit | null {
    const { limits, used } = this
    const reached = (limit: number | null | undefined, value: number) =>
      limit !== null && limit !== undefined && value >= limit
    if (reached(limits.maxInputTokens, used.inputTokens)) return 'maxInputTokens'
    if (reached(limits.maxOutputTokens, used.outputTokens)) return 'maxOutputTokens'
    if (reached(limits.maxCostUsd, used.costUsd)) return 'maxCostUsd'
    if (reached(limits.maxSteps, used.steps)) return 'maxSteps'
    return null
  }
}
