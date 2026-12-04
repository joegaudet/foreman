// RecordedFetch: a fetch that answers from recorded streams (the `recordings/` files of the
// provider packages), for tests with no network and no keys. It gives the body in small pieces,
// so a line or an event can break between two pieces, as on a real network.
import type { JsonValue } from '@foreman-ts/protocol'

/** One recorded answer. */
export interface Recording {
  /** The bytes of the body: SSE, NDJSON or JSON. */
  body: string | Uint8Array
  status?: number
  headers?: Record<string, string>
  /** The size of each piece of the body, in bytes. The default is 64. */
  chunkSize?: number
}

/** A request that the fetch got. A JSON body is parsed; other bodies stay text. */
export interface RecordedRequest {
  url: string
  method: string
  /** The headers, with names in lower case. */
  headers: Record<string, string>
  body: JsonValue | string | null
}

function abortError(): Error {
  const error = new Error('The operation was aborted')
  error.name = 'AbortError'
  return error
}

function parseBody(body: RequestInit['body']): JsonValue | string | null {
  if (body === undefined || body === null) return null
  if (typeof body !== 'string') return String(body)
  try {
    const value: JsonValue = JSON.parse(body)
    return value
  } catch {
    return body
  }
}

function bodyStream(bytes: Uint8Array, size: number, signal?: AbortSignal | null) {
  let offset = 0
  return new ReadableStream<Uint8Array>({
    start(controller) {
      signal?.addEventListener('abort', () => controller.error(abortError()), { once: true })
    },
    pull(controller) {
      if (signal?.aborted) return controller.error(abortError())
      if (offset >= bytes.length) return controller.close()
      controller.enqueue(bytes.slice(offset, offset + size))
      offset += size
    },
  })
}

export class RecordedFetch {
  /** Each request, in the order it came. */
  readonly requests: RecordedRequest[] = []
  #recordings: Recording[]

  constructor(recordings: readonly Recording[]) {
    this.#recordings = [...recordings]
  }

  /** The number of recordings that are left. */
  get remaining(): number {
    return this.#recordings.length
  }

  /** The fetch function to give to a provider. */
  readonly fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers: Record<string, string> = {}
    new Headers(init.headers).forEach((value, name) => {
      headers[name] = value
    })
    this.requests.push({
      url,
      method: init.method ?? 'GET',
      headers,
      body: parseBody(init.body),
    })
    if (init.signal?.aborted) throw abortError()
    const recording = this.#recordings.shift()
    if (!recording)
      throw new Error(`RecordedFetch: no recording for request ${this.requests.length} (${url})`)
    const bytes =
      typeof recording.body === 'string' ? new TextEncoder().encode(recording.body) : recording.body
    return new Response(bodyStream(bytes, recording.chunkSize ?? 64, init.signal), {
      status: recording.status ?? 200,
      headers: recording.headers ?? {},
    })
  }
}
