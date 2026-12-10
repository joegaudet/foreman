// Cost tracking (ADR 0066): the token and cost totals of each session, user, agent and turn of
// the server. The runtime adds one entry for each usage report of a model request. The totals
// stay in memory; a host that must keep them gives `onCost` and writes each entry to its own
// store.
import type { TokenUsage } from '@foreman-ts/core'

/** The usage and the cost of one model request of an agent turn. */
export interface CostEntry {
  session: string
  turn: string
  /** The id of the agent resource. */
  agent: string
  /** The id of the principal that started the turn, or null when it is not known. */
  user: string | null
  /** The model of the agent resource, or null. */
  model: string | null
  usage: TokenUsage
  costUsd: number
}

/** The totals of a scope. `requests` is the number of usage reports. */
export interface CostTotals {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  costUsd: number
  requests: number
}

export interface CostTrackerOptions {
  /** Gets each entry, for example to keep it in a database. */
  onCost?(entry: CostEntry): void
}

const zero = (): CostTotals => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsd: 0,
  requests: 0,
})

function addTo(totals: CostTotals, entry: CostEntry): void {
  totals.inputTokens += entry.usage.inputTokens
  totals.outputTokens += entry.usage.outputTokens
  totals.cacheReadTokens += entry.usage.cacheReadTokens ?? 0
  totals.cacheWriteTokens += entry.usage.cacheWriteTokens ?? 0
  totals.costUsd += entry.costUsd
  totals.requests += 1
}

export class CostTracker {
  readonly #options: CostTrackerOptions
  readonly #total = zero()
  readonly #sessions = new Map<string, CostTotals>()
  readonly #users = new Map<string, CostTotals>()
  readonly #agents = new Map<string, CostTotals>()
  readonly #turns = new Map<string, CostTotals>()
  /** The turns of each session, to forget them with the session. */
  readonly #turnsOf = new Map<string, Set<string>>()

  constructor(options: CostTrackerOptions = {}) {
    this.#options = options
  }

  /** Adds the usage and the cost of one model request. */
  add(entry: CostEntry): void {
    const scope = (map: Map<string, CostTotals>, id: string) => {
      let totals = map.get(id)
      if (totals === undefined) {
        totals = zero()
        map.set(id, totals)
      }
      addTo(totals, entry)
    }
    addTo(this.#total, entry)
    scope(this.#sessions, entry.session)
    scope(this.#agents, entry.agent)
    scope(this.#turns, entry.turn)
    if (entry.user !== null) scope(this.#users, entry.user)
    const turns = this.#turnsOf.get(entry.session) ?? new Set<string>()
    turns.add(entry.turn)
    this.#turnsOf.set(entry.session, turns)
    this.#options.onCost?.(entry)
  }

  session(id: string): CostTotals {
    return { ...(this.#sessions.get(id) ?? zero()) }
  }

  user(id: string): CostTotals {
    return { ...(this.#users.get(id) ?? zero()) }
  }

  agent(id: string): CostTotals {
    return { ...(this.#agents.get(id) ?? zero()) }
  }

  turn(id: string): CostTotals {
    return { ...(this.#turns.get(id) ?? zero()) }
  }

  /** The totals of the server since it started. */
  total(): CostTotals {
    return { ...this.#total }
  }

  /** Forgets the totals of a session and of its turns. The user and agent totals stay. */
  forgetSession(id: string): void {
    for (const turn of this.#turnsOf.get(id) ?? []) this.#turns.delete(turn)
    this.#turnsOf.delete(id)
    this.#sessions.delete(id)
  }
}
