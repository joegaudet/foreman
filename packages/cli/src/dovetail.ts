// A small Dovetail client for the CLI (ADR 0026). It speaks the Dovetail protocol over the SSE
// route of the server (`/foreman/dovetail/sse`): a GET opens the stream of the server frames,
// and a POST to `/foreman/dovetail/sse/<connection>` sends each client frame. It uses only the
// injected `fetch`, so it runs in Node with no `ws` and no Dovetail package, and the tests run it
// against the server in process.
//
// The CLI needs only a part of Dovetail: `hello`, `join` (with `since` to replay the feed of a
// room), the store feed, and `write`. It has no offline queue and no reconnect. When the stream
// closes, the link closes.
import { PROTOCOL_VERSION, parseEvent } from '@foreman-ts/protocol'
import type { JsonValue, SessionEvent } from '@foreman-ts/protocol'
import type { Fetch } from './api'
import { isObject } from './api'

/** The resource type of a session event in the store feed. */
export const EVENT_TYPE = 'foreman-event'

/** The path of the Dovetail routes of a Foreman server. */
export const DOVETAIL_PATH = '/foreman/dovetail'

/** One event of an SSE stream. */
export interface SseEvent {
  event: string
  data: string
}

/**
 * A parser of SSE text that comes in parts. It calls `onEvent` for each full event. A comment
 * (`: ping`) and an event with no data do not make an event.
 */
export function parseSseText(onEvent: (event: SseEvent) => void): (text: string) => void {
  let buffer = ''
  let event = ''
  let data: string[] = []
  return text => {
    buffer += text
    let index = buffer.search(/\r\n|\n|\r/)
    while (index >= 0) {
      const line = buffer.slice(0, index)
      const breakLength = buffer.startsWith('\r\n', index) ? 2 : 1
      buffer = buffer.slice(index + breakLength)
      if (line === '') {
        if (data.length > 0)
          onEvent({ event: event === '' ? 'message' : event, data: data.join('\n') })
        event = ''
        data = []
      } else if (!line.startsWith(':')) {
        const colon = line.indexOf(':')
        const field = colon < 0 ? line : line.slice(0, colon)
        let value = colon < 0 ? '' : line.slice(colon + 1)
        if (value.startsWith(' ')) value = value.slice(1)
        if (field === 'event') event = value
        else if (field === 'data') data.push(value)
      }
      index = buffer.search(/\r\n|\n|\r/)
    }
  }
}

/** A change of the store feed of a room. */
export type FeedOp =
  | { op: 'upsert'; document: { data: unknown } }
  | { op: 'delete'; ref: { type: string; id: string } }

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
}

interface Waiting {
  resolve(message: Record<string, unknown>): void
  reject(error: Error): void
}

/** An error frame or a refused write of the server. */
export class DovetailError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DovetailError'
  }
}

/** One Dovetail connection over SSE. */
export class DovetailLink {
  readonly #fetch: Fetch
  readonly #streamUrl: string
  readonly #reader: ReadableStreamDefaultReader<Uint8Array>
  #postUrl = ''
  #posts: Promise<void> = Promise.resolve()
  #next = 0
  #seq = 0
  #open = true
  readonly #waiting = new Map<string, Waiting>()
  readonly #feeds = new Set<(room: string, op: FeedOp) => void>()
  readonly #events = new Set<(event: SessionEvent) => void>()
  readonly #closes = new Set<() => void>()
  #welcome: Waiting | null = null

  private constructor(
    fetch: Fetch,
    streamUrl: string,
    reader: ReadableStreamDefaultReader<Uint8Array>,
  ) {
    this.#fetch = fetch
    this.#streamUrl = streamUrl
    this.#reader = reader
  }

  /** Opens the stream, sends `hello` with the token, and waits for `welcome`. */
  static async connect(options: DovetailLinkOptions): Promise<DovetailLink> {
    const fetch: Fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init))
    const base = options.baseUrl.replace(/\/+$/, '')
    const streamUrl = `${base}${options.path ?? DOVETAIL_PATH}/sse`
    const response = await fetch(streamUrl, { headers: { accept: 'text/event-stream' } })
    if (!response.ok || response.body === null)
      throw new DovetailError(`The Dovetail stream answered ${response.status}.`)
    const link = new DovetailLink(fetch, streamUrl, response.body.getReader())
    const opened = new Promise<void>((resolve, reject) => {
      link.#welcome = { resolve: () => resolve(), reject }
    })
    void link.#pump()
    await opened
    const welcome = new Promise<Record<string, unknown>>((resolve, reject) => {
      link.#welcome = { resolve, reject }
    })
    link.#send({
      type: 'hello',
      versions: [1],
      client: { name: '@foreman-ts/cli', version: '0.0.0' },
      ...(options.token === undefined ? {} : { token: options.token }),
    })
    await welcome
    return link
  }

  get isOpen(): boolean {
    return this.#open
  }

  /** Joins a room. With `since` (as `c0`), the server sends the feed of the room after it. */
  async join(room: string, since?: string): Promise<void> {
    await this.#request({ type: 'join', room, ...(since === undefined ? {} : { since }) })
  }

  /** Writes one op to the store feed of a room. It resolves on the ack. */
  async write(room: string, op: FeedOp): Promise<void> {
    await this.#request({ type: 'write', room, op })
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

  onClose(listener: () => void): () => void {
    this.#closes.add(listener)
    return () => this.#closes.delete(listener)
  }

  close(): void {
    if (!this.#open) return
    this.#open = false
    void this.#reader.cancel().catch(() => {})
    const error = new DovetailError('The Dovetail link closed.')
    this.#welcome?.reject(error)
    for (const waiting of this.#waiting.values()) waiting.reject(error)
    this.#waiting.clear()
    for (const listener of [...this.#closes]) listener()
  }

  #request(message: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!this.#open) return Promise.reject(new DovetailError('The Dovetail link is closed.'))
    const id = `r${++this.#next}`
    const answer = new Promise<Record<string, unknown>>((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject })
    })
    this.#send({ ...message, id })
    return answer
  }

  #send(message: Record<string, unknown>): void {
    const body = JSON.stringify(message)
    this.#posts = this.#posts.then(async () => {
      if (!this.#open || this.#postUrl === '') return
      try {
        const response = await this.#fetch(this.#postUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
        })
        if (!response.ok) this.close()
      } catch {
        this.close()
      }
    })
  }

  async #pump(): Promise<void> {
    const decoder = new TextDecoder()
    const parse = parseSseText(event => this.#frame(event))
    try {
      for (;;) {
        const { done, value } = await this.#reader.read()
        if (done) break
        parse(decoder.decode(value, { stream: true }))
      }
    } catch {
      // The stream failed or the link cancelled it: the link closes below.
    }
    this.close()
  }

  #frame(event: SseEvent): void {
    let message: unknown
    try {
      message = JSON.parse(event.data)
    } catch {
      return
    }
    if (!isObject(message)) return
    if (event.event === 'open') {
      const connection = message['connection']
      if (typeof connection !== 'string') return
      this.#postUrl = `${this.#streamUrl}/${encodeURIComponent(connection)}`
      this.#welcome?.resolve(message)
      return
    }
    if (event.event !== 'message') return
    switch (message['type']) {
      case 'welcome':
        this.#welcome?.resolve(message)
        this.#welcome = null
        return
      case 'ack':
        this.#answer(message, null)
        return
      case 'reject': {
        const errors = Array.isArray(message['errors']) ? message['errors'] : []
        const first: unknown = errors[0]
        const title = isObject(first) && typeof first['title'] === 'string' ? first['title'] : ''
        this.#answer(message, `${String(message['status'])} ${title}`.trim())
        return
      }
      case 'error': {
        const text = `${String(message['code'])}: ${String(message['message'])}`
        if (typeof message['ref'] === 'string') this.#answer(message, text)
        else if (this.#welcome !== null) {
          this.#welcome.reject(new DovetailError(text))
          this.#welcome = null
        }
        return
      }
      case 'feed':
        this.#feed(message)
        return
    }
  }

  #answer(message: Record<string, unknown>, error: string | null): void {
    const ref = message['ref']
    if (typeof ref !== 'string') return
    const waiting = this.#waiting.get(ref)
    if (waiting === undefined) return
    this.#waiting.delete(ref)
    if (error === null) waiting.resolve(message)
    else waiting.reject(new DovetailError(error))
  }

  #feed(message: Record<string, unknown>): void {
    const room = message['room']
    const ops = message['ops']
    if (typeof room !== 'string' || !Array.isArray(ops)) return
    for (const op of ops) {
      if (!isObject(op)) continue
      if (op['op'] === 'upsert' && isObject(op['document'])) {
        const feedOp: FeedOp = { op: 'upsert', document: { data: op['document']['data'] } }
        for (const listener of [...this.#feeds]) listener(room, feedOp)
        this.#event(op['document']['data'])
      } else if (op['op'] === 'delete' && isObject(op['ref'])) {
        const { type, id } = op['ref']
        if (typeof type !== 'string' || typeof id !== 'string') continue
        for (const listener of [...this.#feeds]) listener(room, { op: 'delete', ref: { type, id } })
      }
    }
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
