// The trace of a session for the inspector (ADR 0061). `ChatSession` keeps no event times, so
// the trace sits between the connection and the session: it reads each event and each turn
// resource, then gives them to the session with no change. It keeps the times of the turns and
// the tool calls (a `Timeline`) and the last events for the events tab.
import { tracked } from '@glimmer/tracking'
import { parseEvent } from '@foreman-ts/protocol'
import type { SessionEvent } from '@foreman-ts/protocol'
import type { ChatConnection, ChatSink } from '@foreman-ts/ember'
import { Timeline } from './timeline.ts'
import type { ToolCallTiming, TurnTiming } from './timeline.ts'

export interface InspectorTraceOptions {
  /** The number of events that the trace keeps for the events tab. Default 200. */
  limit?: number
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export class InspectorTrace {
  /** The number of events that the trace keeps. Older events go, but their times stay. */
  readonly limit: number
  /** The last events, the oldest first. */
  @tracked events: readonly SessionEvent[] = []
  /** The number of valid events that the trace read. */
  @tracked count = 0
  /** Changes each time that the timeline changes, so the readers of the times render again. */
  @tracked private changes = 0
  readonly #timeline = new Timeline()

  constructor(options: InspectorTraceOptions = {}) {
    this.limit = Math.max(1, options.limit ?? 200)
  }

  /**
   * A connection that gives each event and resource to the trace first, then to the session.
   * Give it to the `ChatSession` in place of `connection`.
   */
  wrap(connection: ChatConnection): ChatConnection {
    return {
      connect: (sink: ChatSink) =>
        connection.connect({
          event: raw => {
            this.record(raw)
            sink.event(raw)
          },
          resource: raw => {
            this.resource(raw)
            sink.resource(raw)
          },
          online: open => sink.online(open),
        }),
      send: command => connection.send(command),
    }
  }

  /**
   * Reads a session event. The trace checks it with `parseEvent` (the trust boundary, ADR
   * 0009) and keeps only a valid event. The session keeps the refused events.
   */
  record(raw: unknown): void {
    const result = parseEvent(raw, { from: 'server' })
    if (!result.ok) return
    this.#timeline.add(result.event)
    this.events = [...this.events, result.event].slice(-this.limit)
    this.count += 1
    this.changes += 1
  }

  /** Reads a resource of the store feed. A turn gives its creation time. */
  resource(raw: unknown): void {
    if (!isObject(raw) || raw['type'] !== 'turn' || typeof raw['id'] !== 'string') return
    const attributes = raw['attributes']
    if (!isObject(attributes) || typeof attributes['createdAt'] !== 'string') return
    if (Number.isNaN(Date.parse(attributes['createdAt']))) return
    this.#timeline.created(raw['id'], attributes['createdAt'])
    this.changes += 1
  }

  /** The times of a turn. */
  turn(id: string): TurnTiming {
    void this.changes
    return this.#timeline.turn(id)
  }

  /** The times of a tool call. */
  toolCall(id: string): ToolCallTiming {
    void this.changes
    return this.#timeline.toolCall(id)
  }
}
