// The setup of the inspector render tests: a session on a fake connection, with a trace
// between them, and a clock for the events (`TimedEvents`).
import { settled } from '@ember/test-helpers'
import { ChatSession } from '@foreman-ts/ember'
import type { ChatAgent } from '@foreman-ts/ember'
import { InspectorTrace } from '@foreman-ts/inspector'
import type { InspectorTraceOptions } from '@foreman-ts/inspector'
import type { TurnState, Usage } from '@foreman-ts/protocol'
import { FakeChatConnection, TimedEvents } from '@foreman-ts/test-support'

export const AGENTS: ChatAgent[] = [
  { id: 'planner', name: 'Planner', persona: { name: 'Ada' } },
  { id: 'coder', name: 'Coder' },
]

/** The first time of the clock, and the creation time of each turn resource of a test. */
export const START = '2026-12-04T00:00:00.000Z'

export interface InspectorSetup {
  fake: FakeChatConnection
  session: ChatSession
  trace: InspectorTrace
  /** Session events with a clock. */
  clock: TimedEvents
}

/** A started session on a fake connection, with a trace. Call `session.stop()` at the end. */
export function setupInspector(
  options: { trace?: InspectorTraceOptions; traced?: boolean } = {},
): InspectorSetup {
  const fake = new FakeChatConnection({ session: 's1', settle: settled })
  const trace = new InspectorTrace(options.trace)
  const session = new ChatSession({
    id: 's1',
    user: { id: 'ana', name: 'Ana' },
    connection: options.traced === false ? fake : trace.wrap(fake),
    agents: AGENTS,
  }).start()
  return { fake, session, trace, clock: new TimedEvents(fake, START) }
}

export interface TurnData {
  id: string
  author: 'user' | 'agent'
  by: string
  parent?: string | null
  state?: TurnState
  text?: string
  usage?: Usage | null
  costUsd?: number | null
  createdAt?: string
  startedAt?: string | null
  endedAt?: string | null
}

/** The JSON:API resources of a turn and of its message. */
export function turnResources(turn: TurnData): unknown[] {
  const resources: unknown[] = [
    {
      type: 'turn',
      id: turn.id,
      attributes: {
        state: turn.state ?? 'done',
        author: turn.author,
        authorId: turn.by,
        humanKind: null,
        ...(turn.usage === undefined ? {} : { usage: turn.usage }),
        ...(turn.costUsd === undefined ? {} : { costUsd: turn.costUsd }),
        createdAt: turn.createdAt ?? START,
        ...(turn.startedAt === undefined ? {} : { startedAt: turn.startedAt }),
        ...(turn.endedAt === undefined ? {} : { endedAt: turn.endedAt }),
      },
      relationships: {
        parent: { data: turn.parent ? { type: 'turn', id: turn.parent } : null },
      },
    },
  ]
  if (turn.text !== undefined) {
    resources.push({
      type: 'message',
      id: `${turn.id}-m`,
      attributes: {
        role: turn.author === 'user' ? 'user' : 'assistant',
        parts: [{ type: 'text', text: turn.text }],
        createdAt: START,
      },
      relationships: { turn: { data: { type: 'turn', id: turn.id } } },
    })
  }
  return resources
}

/** Sends the resources of a turn and its message. */
export function sendTurn(fake: FakeChatConnection, turn: TurnData): Promise<void> {
  return fake.resource(...turnResources(turn))
}

export const usage = (
  inputTokens: number,
  outputTokens: number,
  cacheReadTokens = 0,
  cacheWriteTokens = 0,
): Usage => ({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens })
