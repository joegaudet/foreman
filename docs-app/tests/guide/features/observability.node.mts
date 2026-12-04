// The Node-only sample of features/observability.md (ADR 0181): the cost totals of the server.
// ember-tsc checks its types; nothing runs it.
import { CostTracker, createForemanServer } from '@foreman-ts/server'
import type { CostEntry, ForemanServerOptions } from '@foreman-ts/server'

declare const authenticate: ForemanServerOptions['authenticate']
declare const sessionId: string
declare function save(entry: CostEntry): void

const costs = new CostTracker({ onCost: entry => save(entry) })
const server = createForemanServer({ authenticate, costs })
const totals = server.costs.session(sessionId)

export const costUsd: number = totals.costUsd
