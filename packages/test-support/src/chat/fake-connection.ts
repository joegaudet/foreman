// A fake chat connection for tests and stories. It has the shape of `ChatConnection` of
// @foreman-ts/ember, with no dependency on Ember: the test gives events and resources to the
// session, and reads the commands that the session sent.
import type {
  JsonValue,
  MessagePart,
  ServerEvent,
  SessionEventName,
  ToolCallEventName,
  TurnEventName,
  TurnState,
} from '@foreman-ts/protocol'

/** A command that the session sent. `ChatCommand` of @foreman-ts/ember has this shape. */
export interface FakeCommand {
  readonly type: string
}

/** What the fake gives to the session: the `ChatSink` of @foreman-ts/ember. */
export interface FakeChatSink {
  event(raw: unknown): void
  resource(raw: unknown): void
  online(open: boolean): void
}

/** A server event with no envelope. The fake adds `v`, `session`, `seq` and `at`. */
export type FakeEvent = ServerEvent extends infer E
  ? E extends ServerEvent
    ? Omit<E, 'v' | 'session' | 'seq' | 'at'>
    : never
  : never

export interface FakeChatConnectionOptions {
  /** The id of the session. */
  session: string
  /**
   * Runs after each change to the session, so that the UI renders before the next read. A
   * render test gives `settled` of `@ember/test-helpers`.
   */
  settle?: () => Promise<void>
  /** Runs for each command, after the fake records it. A story uses it to answer. */
  respond?: (command: FakeCommand, fake: FakeChatConnection) => void | Promise<void>
}

export interface FakeTurn {
  id: string
  /** The id of the user or of the agent. */
  by: string
  parent?: string | null
  text?: string
  state?: TurnState
  /** The other parts of the message (for example a gen-UI part). */
  parts?: MessagePart[]
  costUsd?: number
}

const AT = '2026-12-04T00:00:00.000Z'

/** The fake connection of one session. */
export class FakeChatConnection {
  readonly session: string
  #sinks = new Set<FakeChatSink>()
  #commands: FakeCommand[] = []
  #seq = 0
  #refusal: string | null = null
  readonly #settle: () => Promise<void>
  readonly #respond: FakeChatConnectionOptions['respond']

  constructor(options: FakeChatConnectionOptions) {
    this.session = options.session
    this.#settle = options.settle ?? (() => Promise.resolve())
    this.#respond = options.respond
  }

  // ---- ChatConnection ----

  connect(sink: FakeChatSink): () => void {
    this.#sinks.add(sink)
    return () => this.#sinks.delete(sink)
  }

  async send(command: FakeCommand): Promise<void> {
    this.#commands.push(command)
    const refusal = this.#refusal
    if (refusal !== null) {
      this.#refusal = null
      throw new Error(refusal)
    }
    await this.#respond?.(command, this)
  }

  // ---- what the test reads (ConnectionHarness reads it in a test) ----

  /** The commands that the session sent, the oldest first. */
  get sent(): readonly FakeCommand[] {
    return [...this.#commands]
  }

  /** True while a session is connected. */
  get connected(): boolean {
    return this.#sinks.size > 0
  }

  // ---- what the test does ----

  /** The next command fails with this message. */
  refuseNext(message: string): void {
    this.#refusal = message
  }

  /** Sends a server event, with its envelope. */
  async emit(event: FakeEvent): Promise<void> {
    const full = { v: 1, session: this.session, seq: this.#seq++, at: AT, ...event }
    for (const sink of this.#sinks) sink.event(full)
    await this.#settle()
  }

  /** Sends a value as it is, with no envelope (for example an event that is not valid). */
  async emitRaw(raw: unknown): Promise<void> {
    for (const sink of this.#sinks) sink.event(raw)
    await this.#settle()
  }

  /** Sends resources of the store feed. */
  async resource(...resources: unknown[]): Promise<void> {
    for (const resource of resources) for (const sink of this.#sinks) sink.resource(resource)
    await this.#settle()
  }

  /** Opens or closes the connection. */
  async online(open: boolean): Promise<void> {
    for (const sink of this.#sinks) sink.online(open)
    await this.#settle()
  }

  /** Sends a session machine event. */
  session$(event: SessionEventName, ...args: JsonValue[]): Promise<void> {
    return this.emit({ type: 'machine', machine: 'session', id: this.session, event, args })
  }

  /** Sends a turn machine event. */
  turn$(id: string, event: TurnEventName, ...args: JsonValue[]): Promise<void> {
    return this.emit({ type: 'machine', machine: 'turn', id, event, args })
  }

  /** Sends a tool-call machine event. */
  toolCall$(id: string, event: ToolCallEventName, ...args: JsonValue[]): Promise<void> {
    return this.emit({ type: 'machine', machine: 'tool-call', id, event, args })
  }

  // ---- scripts ----

  /** The resources of a user turn and its message. The turn is `done`. */
  userTurn(turn: FakeTurn): Promise<void> {
    return this.resource(...this.#turnResources('user', { state: 'done', ...turn }))
  }

  /** The resources of an agent turn and its message, in the state `state` (default `done`). */
  agentTurn(turn: FakeTurn): Promise<void> {
    return this.resource(...this.#turnResources('agent', { state: 'done', ...turn }))
  }

  /**
   * A full agent answer over the events: the session gives the turn to the agent, the turn
   * streams the text in two deltas, finishes, and the session goes idle.
   */
  async answer(turn: Omit<FakeTurn, 'state'> & { text: string }): Promise<void> {
    await this.resource(...this.#turnResources('agent', { ...turn, text: '', state: 'pending' }))
    await this.session$('submit', [turn.by])
    await this.turn$(turn.id, 'stream')
    const half = Math.ceil(turn.text.length / 2)
    for (const text of [turn.text.slice(0, half), turn.text.slice(half)]) {
      await this.emit({ type: 'token.delta', turn: turn.id, message: `${turn.id}-m`, text })
    }
    await this.turn$(turn.id, 'finish')
    await this.session$('agentDone')
  }

  #turnResources(author: 'user' | 'agent', turn: FakeTurn): unknown[] {
    const parent = turn.parent ?? null
    const parts: MessagePart[] = [
      ...(turn.text === undefined || turn.text === ''
        ? []
        : [{ type: 'text' as const, text: turn.text }]),
      ...(turn.parts ?? []),
    ]
    return [
      {
        type: 'turn',
        id: turn.id,
        attributes: {
          state: turn.state ?? 'done',
          author,
          authorId: turn.by,
          humanKind: null,
          usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
          costUsd: turn.costUsd ?? 0,
          createdAt: AT,
        },
        relationships: {
          session: { data: { type: 'session', id: this.session } },
          parent: { data: parent === null ? null : { type: 'turn', id: parent } },
        },
      },
      {
        type: 'message',
        id: `${turn.id}-m`,
        attributes: { role: author === 'user' ? 'user' : 'assistant', parts, createdAt: AT },
        relationships: { turn: { data: { type: 'turn', id: turn.id } } },
      },
    ]
  }
}
