import { describe, expect, it } from 'vitest'
import { RecordedFetch } from '../src/index.ts'

async function chunksOf(response: Response): Promise<string[]> {
  const reader = response.body?.getReader()
  if (!reader) throw new Error('no body')
  const decoder = new TextDecoder()
  const chunks: string[] = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return chunks
    chunks.push(decoder.decode(value))
  }
}

describe('RecordedFetch', () => {
  it('answers each request with the next recording, in pieces, and records the request', async () => {
    const recorded = new RecordedFetch([
      {
        body: 'data: one\n\ndata: two\n\n',
        chunkSize: 7,
        headers: { 'content-type': 'text/event-stream' },
      },
      { body: '{"error":"busy"}', status: 429, headers: { 'retry-after': '2' } },
    ])
    const first = await recorded.fetch('https://api.example.com/v1/x', {
      method: 'POST',
      headers: { 'X-Api-Key': 'k', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'm' }),
    })
    expect(first.status).toBe(200)
    expect(first.headers.get('content-type')).toBe('text/event-stream')
    expect(await chunksOf(first)).toEqual(['data: o', 'ne\n\ndat', 'a: two\n', '\n'])

    const second = await recorded.fetch(new URL('https://api.example.com/v1/y'))
    expect(second.status).toBe(429)
    expect(second.headers.get('retry-after')).toBe('2')
    expect(await second.text()).toBe('{"error":"busy"}')

    expect(recorded.requests).toEqual([
      {
        url: 'https://api.example.com/v1/x',
        method: 'POST',
        headers: { 'x-api-key': 'k', 'content-type': 'application/json' },
        body: { model: 'm' },
      },
      { url: 'https://api.example.com/v1/y', method: 'GET', headers: {}, body: null },
    ])
    expect(recorded.remaining).toBe(0)
  })

  it('fails when the script has no recording left', async () => {
    const recorded = new RecordedFetch([])
    await expect(recorded.fetch('https://x.test/')).rejects.toThrow(
      'RecordedFetch: no recording for request 1 (https://x.test/)',
    )
  })

  it('rejects with an AbortError when the signal aborts', async () => {
    const recorded = new RecordedFetch([{ body: 'a'.repeat(10), chunkSize: 1 }])
    const controller = new AbortController()
    const response = await recorded.fetch('https://x.test/', { signal: controller.signal })
    const reader = response.body?.getReader()
    await reader?.read()
    controller.abort()
    await expect(reader?.read()).rejects.toMatchObject({ name: 'AbortError' })
    controller.abort()
    await expect(
      recorded.fetch('https://x.test/', { signal: controller.signal }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    })
  })
})
