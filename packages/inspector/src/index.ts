// The public API of @foreman-ts/inspector: the inspector panel (M10, ADR 0061).
export { default as Inspector } from './inspector.gts'
export type { InspectorSignature } from './inspector.gts'
export { default as InspectorSummary } from './summary.gts'
export type { InspectorSummarySignature } from './summary.gts'
export { default as InspectorTurns } from './turns.gts'
export type { InspectorTurnsSignature } from './turns.gts'
export { default as InspectorTurn } from './turn.gts'
export type { InspectorTurnSignature } from './turn.gts'
export { default as InspectorMachines } from './machines.gts'
export type { InspectorMachinesSignature } from './machines.gts'
export { default as InspectorEvents } from './events.gts'
export type { InspectorEventsSignature } from './events.gts'
export { INSPECTOR_TABS, InspectorMachine, InspectorStates } from './machine.ts'
export type { InspectorTab } from './machine.ts'
export { InspectorTrace } from './trace.ts'
export type { InspectorTraceOptions } from './trace.ts'
export { Timeline, durationMs } from './timeline.ts'
export type { ToolCallTiming, TurnTiming } from './timeline.ts'
export {
  cacheHitRate,
  eventSummary,
  formatClock,
  formatCount,
  formatDuration,
  formatPercent,
  formatUsd,
  sumUsage,
} from './format.ts'
export type { UsageLike, UsageTotals } from './format.ts'
