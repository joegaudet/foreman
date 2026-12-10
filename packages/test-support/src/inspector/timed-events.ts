// Session events with times, for the inspector tests and stories. `FakeChatConnection` gives
// each event the same time, so the inspector cannot show a latency. `TimedEvents` keeps a
// clock: a test moves it with `advance`, and each event gets the time of the clock.
import type {
  JsonValue,
  SessionEventName,
  ToolCallEventName,
  TurnEventName,
} from '@foreman-ts/protocol'
import type { FakeEvent } from '../chat/fake-connection'

/** The part of `FakeChatConnection` that `TimedEvents` uses. */
export interface TimedEventsTarget {
  readonly session: string
  emitRaw(raw: unknown): Promise<void>
}

export class TimedEvents {
  readonly #target: TimedEventsTarget
  #now: number
  #seq: number

  /**
   * @param target the fake connection.
   * @param start the first time of the clock. Default `2026-12-04T00:00:00.000Z`, the time of
   *   the resources of the fake.
   * @param seq the first `seq`. Default 1000, after the events of the fake.
   */
  constructor(target: TimedEventsTarget, start = '2026-12-04T00:00:00.000Z', seq = 1000) {
    this.#target = target
    this.#now = Date.parse(start)
    this.#seq = seq
  }

  /** The time of the clock, in ISO 8601. */
  get now(): string {
    return new Date(this.#now).toISOString()
  }

  /** Moves the clock forward. */
  advance(ms: number): this {
    this.#now += ms
    return this
  }

  /** Sends a server event at the time of the clock. */
  emit(event: FakeEvent): Promise<void> {
    const seq = this.#seq++
    return this.#target.emitRaw({
      v: 1,
      session: this.#target.session,
      seq,
      at: this.now,
      ...event,
    })
  }

  /** Sends a session machine event. */
  session$(event: SessionEventName, ...args: JsonValue[]): Promise<void> {
    return this.emit({ type: 'machine', machine: 'session', id: this.#target.session, event, args })
  }

  /** Sends a turn machine event. */
  turn$(id: string, event: TurnEventName, ...args: JsonValue[]): Promise<void> {
    return this.emit({ type: 'machine', machine: 'turn', id, event, args })
  }

  /** Sends a tool-call machine event. */
  toolCall$(id: string, event: ToolCallEventName, ...args: JsonValue[]): Promise<void> {
    return this.emit({ type: 'machine', machine: 'tool-call', id, event, args })
  }

  /** Sends text that the model streams into the message `<turn>-m` of a turn. */
  delta(turn: string, text: string): Promise<void> {
    return this.emit({ type: 'token.delta', turn, message: `${turn}-m`, text })
  }
}
