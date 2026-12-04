// Readers for the HTTP streams of the providers: lines, server-sent events (SSE) and
// newline-delimited JSON (NDJSON). They use only web APIs, so they run in Node and in a
// browser.
import type { JsonValue } from '@foreman-ts/protocol'

/** Gives each line of a byte stream. CRLF and LF end a line. */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder()
  const reader = body.getReader()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      let end = buffer.indexOf('\n')
      while (end >= 0) {
        const line = buffer.slice(0, end)
        yield line.endsWith('\r') ? line.slice(0, -1) : line
        buffer = buffer.slice(end + 1)
        end = buffer.indexOf('\n')
      }
      if (done) break
    }
    if (buffer.length > 0) yield buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer
  } finally {
    reader.releaseLock()
  }
}

/** One server-sent event. The name is `message` when the event has no `event:` line. */
export interface SseEvent {
  event: string
  data: string
}

/** Gives each server-sent event of a byte stream. */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  let event = ''
  let data: string[] = []
  const take = (): SseEvent | null => {
    const result = data.length > 0 ? { event: event || 'message', data: data.join('\n') } : null
    event = ''
    data = []
    return result
  }
  for await (const line of readLines(body)) {
    if (line === '') {
      const result = take()
      if (result) yield result
      continue
    }
    if (line.startsWith(':')) continue
    const colon = line.indexOf(':')
    const field = colon < 0 ? line : line.slice(0, colon)
    let value = colon < 0 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'event') event = value
    else if (field === 'data') data.push(value)
  }
  const result = take()
  if (result) yield result
}

/** Gives the JSON value of each line of a byte stream that is not empty. */
export async function* readNdjson(body: ReadableStream<Uint8Array>): AsyncGenerator<JsonValue> {
  for await (const line of readLines(body)) {
    if (line.trim() === '') continue
    yield JSON.parse(line) as JsonValue
  }
}

/** The wait that a rate-limit answer asks for, in milliseconds, or undefined. */
export function retryAfterMs(headers: Headers, now = Date.now()): number | undefined {
  const ms = Number(headers.get('retry-after-ms') ?? NaN)
  if (Number.isFinite(ms) && ms >= 0) return ms
  const value = headers.get('retry-after')
  if (value === null) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : Math.max(0, date - now)
}

function messageOf(text: string): string {
  try {
    const value: unknown = JSON.parse(text)
    if (value && typeof value === 'object' && 'error' in value) {
      const error = value.error
      if (typeof error === 'string') return error
      if (error && typeof error === 'object' && 'message' in error) return String(error.message)
    }
    if (value && typeof value === 'object' && 'message' in value) return String(value.message)
  } catch {
    // The body is not JSON: use its text.
  }
  return text.trim().slice(0, 500)
}

/** An HTTP answer that is not a success. */
export class HttpError extends Error {
  override readonly name = 'HttpError'
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message)
  }

  /** True for a rate limit (429), an overload (529) and a server error (5xx). */
  get retryable(): boolean {
    return this.status === 429 || this.status >= 500
  }

  static async from(response: Response): Promise<HttpError> {
    const text = await response.text().catch(() => '')
    const detail = messageOf(text) || response.statusText
    return new HttpError(
      response.status,
      `HTTP ${response.status}: ${detail}`,
      retryAfterMs(response.headers),
    )
  }
}
