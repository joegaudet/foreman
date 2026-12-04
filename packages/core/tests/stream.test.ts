import { describe, expect, it } from 'vitest'
import { HttpError, readLines, readNdjson, readSse, retryAfterMs } from '../src/index.ts'

/** A body that gives the text in pieces of `size` bytes, so a line can break in a piece. */
function body(text: string, size = 3): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text)
  let offset = 0
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) return controller.close()
      controller.enqueue(bytes.slice(offset, offset + size))
      offset += size
    },
  })
}

async function collect<T>(items: AsyncIterable<T>): Promise<T[]> {
  const all: T[] = []
  for await (const item of items) all.push(item)
  return all
}

describe('readLines', () => {
  it('gives each line, with CRLF and LF, and a last line with no end', async () => {
    expect(await collect(readLines(body('a\r\nbé\nc', 1)))).toEqual(['a', 'bé', 'c'])
  })
})

describe('readSse', () => {
  it('gives each event with its name and its data lines joined', async () => {
    const text =
      ': a comment\n\nevent: ping\ndata: {}\n\ndata: one\ndata: two\n\nevent: last\ndata: x'
    expect(await collect(readSse(body(text)))).toEqual([
      { event: 'ping', data: '{}' },
      { event: 'message', data: 'one\ntwo' },
      { event: 'last', data: 'x' },
    ])
  })

  it('removes only the first space after the colon', async () => {
    expect(await collect(readSse(body('data:  two spaces\n\n')))).toEqual([
      { event: 'message', data: ' two spaces' },
    ])
  })
})

describe('readNdjson', () => {
  it('parses each line that is not empty', async () => {
    expect(await collect(readNdjson(body('{"a":1}\n\n{"b":[2]}\n')))).toEqual([
      { a: 1 },
      { b: [2] },
    ])
  })
})

describe('retryAfterMs', () => {
  it('reads retry-after-ms, then retry-after in seconds or as a date', () => {
    const now = Date.parse('2026-12-04T10:00:00Z')
    expect(retryAfterMs(new Headers({ 'retry-after-ms': '250' }), now)).toBe(250)
    expect(retryAfterMs(new Headers({ 'retry-after': '2' }), now)).toBe(2000)
    expect(retryAfterMs(new Headers({ 'retry-after': 'Fri, 04 Dec 2026 10:00:03 GMT' }), now)).toBe(
      3000,
    )
    expect(retryAfterMs(new Headers(), now)).toBeUndefined()
  })
})

describe('HttpError', () => {
  it('reads the message of a JSON error body and the wait of a rate limit', async () => {
    const response = new Response(JSON.stringify({ error: { message: 'Slow down' } }), {
      status: 429,
      headers: { 'retry-after': '1' },
    })
    const error = await HttpError.from(response)
    expect(error.status).toBe(429)
    expect(error.message).toBe('HTTP 429: Slow down')
    expect(error.retryAfterMs).toBe(1000)
    expect(error.retryable).toBe(true)
  })

  it('uses a plain error string or the text of the body', async () => {
    const plain = await HttpError.from(new Response('{"error":"model not found"}', { status: 404 }))
    expect(plain.message).toBe('HTTP 404: model not found')
    expect(plain.retryable).toBe(false)
    const text = await HttpError.from(new Response('Bad gateway', { status: 502 }))
    expect(text.message).toBe('HTTP 502: Bad gateway')
    expect(text.retryable).toBe(true)
  })
})
