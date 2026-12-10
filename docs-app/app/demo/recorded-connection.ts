// The connection of the recorded scenes of the demo (ADR 0180). It plays a recorded session:
// for each command of the chat, the recording gives the resources and the session events that
// the server sent, and the connection gives them to the chat with a pace. It runs no agent and
// keeps no history: the chat makes the branches from the `parent` of each turn.
import { waitForPromise } from '@ember/test-waiters'
import type { ChatCommand, ChatConnection, ChatSink } from '@foreman-ts/ember'

/** One thing that the server sent: a resource of the store feed, or a session event. */
export type Frame = { resource: Record<string, unknown> } | { event: Record<string, unknown> }

/** A recorded session: what the server sent at the start, and for each command. */
export interface Recording {
  /** The frames of the start of the session. */
  start?: (ids: Ids) => Frame[]
  /**
   * The frames that answer a command, or null when the recording has no answer for it. `ids`
   * gives new ids for the turns of the answer.
   */
  answer: (command: ChatCommand, ids: Ids) => Frame[] | null
}

/** Gives a new id with a prefix: `turn-1`, `turn-2`… */
export type Ids = (prefix: string) => string

export interface RecordedConnectionOptions {
  session: string
  recording: Recording
  /** The wait before each frame, in ms. */
  paceMs: number
  /** The time of the events. Default: the system clock. */
  clock?: () => Date
}

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

/** A `ChatConnection` that plays a recorded session. */
export class RecordedConnection implements ChatConnection {
  readonly #options: RecordedConnectionOptions
  readonly #sinks = new Set<ChatSink>()
  #seq = 0
  #count = 0
  /** The frames play one after the other, also when two commands come at once. */
  #queue: Promise<void> = Promise.resolve()

  constructor(options: RecordedConnectionOptions) {
    this.#options = options
  }

  connect(sink: ChatSink): () => void {
    this.#sinks.add(sink)
    sink.online(true)
    const start = this.#options.recording.start?.(this.#ids)
    if (start !== undefined) this.#play(start)
    return () => this.#sinks.delete(sink)
  }

  send(command: ChatCommand): Promise<void> {
    const frames = this.#options.recording.answer(command, this.#ids)
    if (frames === null) {
      return Promise.reject(new Error(`This recorded scene has no answer for “${command.type}”.`))
    }
    this.#play(frames)
    return Promise.resolve()
  }

  /** Resolves when the frames of the last command are played. */
  settled(): Promise<void> {
    return this.#queue
  }

  #ids: Ids = prefix => {
    this.#count += 1
    return `${prefix}-${this.#count}`
  }

  /** Plays the frames after the frames before them. A test waits until they are played. */
  #play(frames: readonly Frame[]): void {
    this.#queue = waitForPromise(this.#queue.then(() => this.#playNow(frames)))
  }

  async #playNow(frames: readonly Frame[]): Promise<void> {
    for (const frame of frames) {
      await wait(this.#options.paceMs)
      if ('resource' in frame) {
        for (const sink of this.#sinks) sink.resource(frame.resource)
        continue
      }
      const at = (this.#options.clock?.() ?? new Date()).toISOString()
      const event = { v: 1, session: this.#options.session, seq: this.#seq++, at, ...frame.event }
      for (const sink of this.#sinks) sink.event(event)
    }
  }
}
