// The views of the inspector: plain values that the templates show, made from the session and
// the trace. Each getter of a component calls these functions, so the values follow the
// tracked state of the session.
import type { ChatSession, ChatToolCall, ChatTurn } from '@foreman-ts/ember'
import type { TurnState } from '@foreman-ts/protocol'
import {
  cacheHitRate,
  formatClock,
  formatCount,
  formatDuration,
  formatPercent,
  formatUsd,
  sumUsage,
} from './format.ts'
import type { InspectorTrace } from './trace.ts'

/** The text for a value that the turn does not have (for example the usage of a user turn). */
export const NONE = 'None'

const ENDED: readonly TurnState[] = ['done', 'error', 'cancelled']

/** One turn, as the table and the detail show it. */
export interface TurnView {
  id: string
  /** `#1`, `#2`…: the place of the turn in the session. */
  number: string
  author: string
  /** The author with its kind and id: `Ada (agent planner)`. */
  authorDetail: string
  state: TurnState
  tokens: string
  cache: string
  cost: string
  latency: string
  started: string
  firstToken: string
  inputTokens: string
  outputTokens: string
  cacheRead: string
  cacheWrite: string
  cacheHitRate: string
  /** The last user message before the turn (or the turn itself), or null. */
  prompt: string | null
  output: string
  error: string | null
  toolCalls: ToolCallView[]
}

export interface ToolCallView {
  id: string
  name: string
  state: string
  latency: string
}

/** The latency of a turn: a duration, `Running` before its end, or `Not known`. */
function latencyOf(turn: ChatTurn, trace: InspectorTrace | undefined): string {
  if (turn.author === 'user') return NONE
  const ms = trace?.turn(turn.id).latencyMs ?? null
  if (ms !== null) return formatDuration(ms)
  return ENDED.includes(turn.state) || trace === undefined ? 'Not known' : 'Running'
}

/** The text of the nearest user turn: the turn itself or one of its parents. */
function promptOf(session: ChatSession, turn: ChatTurn): string | null {
  const seen = new Set<string>()
  let current: ChatTurn | undefined = turn
  while (current !== undefined && !seen.has(current.id)) {
    if (current.author === 'user') return current.text
    seen.add(current.id)
    const parent: string | null = current.parentId
    current = parent === null ? undefined : session.turns.find(other => other.id === parent)
  }
  return null
}

function toolCallView(call: ChatToolCall, trace: InspectorTrace | undefined): ToolCallView {
  const ms = trace?.toolCall(call.id).latencyMs ?? null
  let latency = formatDuration(ms)
  if (ms === null && trace !== undefined) {
    const running = ['proposed', 'awaitingApproval', 'running'].includes(call.state)
    latency = running ? 'Running' : 'Not known'
  }
  return { id: call.id, name: call.name, state: call.state, latency }
}

export function turnView(
  session: ChatSession,
  turn: ChatTurn,
  index: number,
  trace: InspectorTrace | undefined,
): TurnView {
  const timing = trace?.turn(turn.id)
  const usage = turn.usage
  const isAgent = turn.author === 'agent'
  const rate = usage === null ? null : cacheHitRate(usage)
  const author = session.personaOf(turn).name
  return {
    id: turn.id,
    number: `#${index + 1}`,
    author,
    authorDetail: `${author} (${turn.author} ${turn.authorId})`,
    state: turn.state,
    tokens:
      usage === null
        ? NONE
        : `${formatCount(usage.inputTokens)} in, ${formatCount(usage.outputTokens)} out`,
    cache:
      usage === null ? NONE : `${formatCount(usage.cacheReadTokens)} read (${formatPercent(rate)})`,
    cost: turn.costUsd === null ? NONE : formatUsd(turn.costUsd),
    latency: latencyOf(turn, trace),
    started:
      timing?.startedAt === null || timing === undefined
        ? 'Not known'
        : formatClock(timing.startedAt),
    firstToken: isAgent ? formatDuration(timing?.firstTokenMs ?? null) : NONE,
    inputTokens: usage === null ? NONE : formatCount(usage.inputTokens),
    outputTokens: usage === null ? NONE : formatCount(usage.outputTokens),
    cacheRead: usage === null ? NONE : formatCount(usage.cacheReadTokens),
    cacheWrite: usage === null ? NONE : formatCount(usage.cacheWriteTokens),
    cacheHitRate: usage === null ? NONE : formatPercent(rate),
    prompt: promptOf(session, turn),
    output: turn.text,
    error: turn.error,
    toolCalls: turn.toolCalls.map(call => toolCallView(call, trace)),
  }
}

/** The totals of the session: tokens, cache and cost of all the turns, and the latency. */
export interface TotalsView {
  turns: string
  tokens: string
  cache: string
  cacheDetail: string
  cost: string
  latency: string
}

export function totalsView(session: ChatSession, trace: InspectorTrace | undefined): TotalsView {
  const totals = sumUsage(session.turns)
  const rate = formatPercent(cacheHitRate(totals))
  const latencies = session.turns
    .filter(turn => turn.author === 'agent')
    .map(turn => trace?.turn(turn.id).latencyMs ?? null)
    .filter(ms => ms !== null)
  return {
    turns: String(session.turns.length),
    tokens: `${formatCount(totals.inputTokens)} in, ${formatCount(totals.outputTokens)} out`,
    cache: `${formatCount(totals.cacheReadTokens)} read (${rate})`,
    cacheDetail: `${formatCount(totals.cacheReadTokens)} read, ${formatCount(totals.cacheWriteTokens)} written (${rate})`,
    cost: formatUsd(totals.costUsd),
    latency:
      latencies.length === 0 ? 'Not known' : formatDuration(latencies.reduce((a, b) => a + b, 0)),
  }
}

/** One row of the machines tab. */
export interface MachineView {
  key: string
  machine: string
  id: string
  state: string
  detail: string
}

export function machineViews(session: ChatSession): MachineView[] {
  const holder = session.holder ?? 'none'
  const rows: MachineView[] = [
    {
      key: 'session',
      machine: 'session',
      id: session.id,
      state: session.state,
      detail: `mode ${session.mode}, holder ${holder}`,
    },
    {
      key: 'outbox',
      machine: 'outbox',
      id: session.id,
      state: session.outbox.state.value,
      detail: `${session.queued.length} queued`,
    },
    {
      key: 'composer',
      machine: 'composer',
      id: session.id,
      state: session.composer.state.value,
      detail: session.editOf === null ? NONE : `edits ${session.editOf}`,
    },
  ]
  for (const turn of session.turns) {
    const details = [
      turn.humanKind === null ? null : `human step ${turn.humanKind}`,
      turn.error,
    ].filter(detail => detail !== null)
    rows.push({
      key: `turn:${turn.id}`,
      machine: 'turn',
      id: turn.id,
      state: turn.state,
      detail: details.length === 0 ? NONE : details.join(', '),
    })
    for (const call of turn.toolCalls) {
      rows.push({
        key: `tool-call:${call.id}`,
        machine: 'tool-call',
        id: call.id,
        state: call.state,
        detail: call.reason === null ? call.name : `${call.name}, ${call.reason}`,
      })
    }
    for (const approval of turn.approvals) {
      rows.push({
        key: `approval:${approval.id}`,
        machine: 'approval',
        id: approval.id,
        state: approval.state,
        detail: approval.kind,
      })
    }
  }
  return rows
}
