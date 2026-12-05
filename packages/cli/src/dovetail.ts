// The Dovetail link of the CLI (ADR 0026, ADR 0170). It wraps the `Connection` of
// `@dovetail-ts/core` on the SSE transport (`/foreman/dovetail/sse`), with the injected `fetch`.
// The connection connects again after a drop with a backoff, joins its rooms again from the
// last feed cursor, and sends a ping each 30 s: the server closes a connection that sends no
// frame for 60 s (ADR 0126).
//
// The link gives the CLI what it needs: `join`, `write`, the store feed of each room, the session
// events after `parseEvent`, and `onClose` when the link stops for good (a close, or a token
// that the server refuses).
import { ALWAYS_ONLINE, Connection, ConnectionState } from '@dovetail-ts/core'
import type { BackoffOptions, Timers } from '@dovetail-ts/core'
import { SseTransport } from '@dovetail-ts/transport-sse'
import { PROTOCOL_VERSION, parseEvent } from '@foreman-ts/protocol'
import type { JsonValue, SessionEvent } from '@foreman-ts/protocol'
import type { Fetch } from './api'
import { isObject } from './api'
import { VERSION } from './version'

/** The resource type of a session event in the store feed. */
export const EVENT_TYPE = 'foreman-event'

/** The path of the Dovetail routes of a Foreman server. */
export const DOVETAIL_PATH = '/foreman/dovetail'

/** The time between two pings. The server closes a connection with no frame for 60 s. */
export const HEARTBEAT_MS = 30_000

/** A change of the store feed of a room. */
export type FeedOp = Parameters<Connection['write']>[2]

/** The result of a tool, as a client sends it. */
export type ToolResultBody =
  | { toolCall: string; ok: true; result: JsonValue }
  | { toolCall: string; ok: false; error: { message: string; code?: string } }

export interface DovetailLinkOptions {
  /** The origin of the Foreman server. */
  baseUrl: string
  token?: string
  fetch?: Fetch
  /** The path of the Dovetail routes. Default `/foreman/dovetail`. */
  path?: string
  /** The steps of the reconnect delay. Default: 500 ms to 30 s. */
  backoff?: BackoffOptions
  /** The timers of the backoff, the answers and the heartbeat. Default: the global timers. */
  clock?: Timers
}

/** An error frame, a refused join or a refused write of the server. */
export class DovetailError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DovetailError'
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** One Dovetail connection over SSE, with reconnect. */
export class DovetailLink {
  readonly #connection: Connection
  readonly #events = new Set<(event: SessionEvent) => void>()
  readonly #feeds = new Set<(room: string, op: FeedOp) => void>()
  readonly #closes = new Set<() => void>()
  #closed = false
  #writes = 0
  #seq = 0

  private constructor(connection: Connection) {
    this.#connection = connection
    connection.onMessage('feed', message => {
      for (const op of message.ops) {
        for (const listener of [...this.#feeds]) listener(message.room, op)
        if (op.op === 'upsert') this.#event(op.document.data)
      }
    })
    connection.onStateChange(state => {
      // A refused token does not change on a retry, and a fatal error closes the connection.
      if (state === ConnectionState.Closed || this.#refused()) this.close()
    })
  }

  /** Connects, sends `hello` with the token, and resolves at the `welcome`. */
  static async connect(options: DovetailLinkOptions): Promise<DovetailLink> {
    const fetch: Fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init))
    const url = `${options.baseUrl.replace(/\/+$/, '')}${options.path ?? DOVETAIL_PATH}/sse`
    const connection = new Connection({
      transport: () => new SseTransport({ url, fetch }),
      getToken: () => options.token,
      network: ALWAYS_ONLINE,
      client: { name: '@foreman-ts/cli', version: VERSION },
      heartbeatInterval: HEARTBEAT_MS,
      ...(options.backoff === undefined ? {} : { backoff: options.backoff }),
      ...(options.clock === undefined ? {} : { clock: options.clock }),
    })
    const link = new DovetailLink(connection)
    await new Promise<void>((resolve, reject) => {
      const stop = connection.onStateChange(state => {
        if (state === ConnectionState.Open) {
          stop()
          resolve()
        } else if (link.#closed || state === ConnectionState.Reconnecting) {
          // Reconnect is for a link that opened once. A first attempt that fails is an error.
          stop()
          link.close()
          const error = connection.error
          reject(
            new DovetailError(
              error === undefined
                ? `The CLI cannot connect to ${url}.`
                : `${error.code}: ${error.message}`,
            ),
          )
        }
      })
      connection.connect()
    })
    return link
  }

  /** True when the link can send now. It is false while the link connects again. */
  get isOpen(): boolean {
    return this.#connection.isOpen
  }

  /** True when the link stopped for good. */
  get isClosed(): boolean {
    return this.#closed
  }

  /** Joins a room, now and after each reconnect. With `since` (as `c0`), the feed replays. */
  async join(room: string, since?: string): Promise<void> {
    try {
      await this.#connection.join(room, since)
    } catch (error) {
      const code = isObject(error) && typeof error['code'] === 'string' ? `${error['code']}: ` : ''
      throw new DovetailError(`${code}${messageOf(error)}`)
    }
  }

  /** Writes one op to the store feed of a room. It resolves on the ack. */
  async write(room: string, op: FeedOp): Promise<void> {
    const answer = await this.#connection.write(`w${++this.#writes}`, room, op)
    if (answer.status === 'reject') {
      const first = answer.reject.errors[0]
      throw new DovetailError(
        `${answer.reject.status} ${first?.detail ?? first?.title ?? ''}`.trim(),
      )
    }
  }

  /** Sends a `tool.result` event to the room of a session. */
  async sendToolResult(session: string, result: ToolResultBody): Promise<void> {
    const event = {
      v: PROTOCOL_VERSION,
      session,
      seq: this.#seq++,
      at: new Date().toISOString(),
      type: 'tool.result',
      ...result,
    }
    await this.write(`session:${session}`, {
      op: 'upsert',
      document: {
        data: { type: EVENT_TYPE, id: `${session}:cli:${result.toolCall}`, attributes: { event } },
      },
    })
  }

  /** Calls `listener` with each op of the store feed of each room. */
  onFeed(listener: (room: string, op: FeedOp) => void): () => void {
    this.#feeds.add(listener)
    return () => this.#feeds.delete(listener)
  }

  /** Calls `listener` with each session event of the feed, after parseEvent checks it. */
  onEvent(listener: (event: SessionEvent) => void): () => void {
    this.#events.add(listener)
    return () => this.#events.delete(listener)
  }

  /** Calls `listener` when the link stops for good. A drop and a reconnect do not call it. */
  onClose(listener: () => void): () => void {
    this.#closes.add(listener)
    return () => this.#closes.delete(listener)
  }

  close(): void {
    if (this.#closed) return
    this.#closed = true
    this.#connection.close()
    for (const listener of [...this.#closes]) listener()
  }

  #refused(): boolean {
    return (
      this.#connection.state === ConnectionState.Reconnecting &&
      this.#connection.error?.code === 'unauthorized'
    )
  }

  /** Gives a `foreman-event` resource to parseEvent, the trust boundary. */
  #event(data: unknown): void {
    if (!isObject(data) || data['type'] !== EVENT_TYPE || !isObject(data['attributes'])) return
    const input = data['attributes']['event']
    let parsed = parseEvent(input, { from: 'server' })
    if (!parsed.ok) parsed = parseEvent(input, { from: 'client' })
    if (!parsed.ok) return
    for (const listener of [...this.#events]) listener(parsed.event)
  }
}
