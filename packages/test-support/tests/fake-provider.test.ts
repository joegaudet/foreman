import { describe, expect, it } from 'vitest'
import type { ProviderChunk, ProviderRequest } from '@foreman-ts/protocol'
import { FakeProvider } from '../src/index.ts'

const request = (text: string): ProviderRequest => ({
  model: 'fake-model',
  messages: [{ role: 'user', content: [{ type: 'text', text }] }],
})

async function collect(stream: AsyncIterable<ProviderChunk>): Promise<ProviderChunk[]> {
  const chunks: ProviderChunk[] = []
  for await (const chunk of stream) chunks.push(chunk)
  return chunks
}

describe('FakeProvider', () => {
  it('streams the answers of its script in order, and records each request', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('Hello there'),
      FakeProvider.toolCall('search', { q: 'Halifax' }, 'c1'),
    ])
    expect(await collect(provider.stream(request('Hi')))).toEqual([
      { type: 'text-delta', text: 'Hello' },
      { type: 'text-delta', text: ' there' },
      { type: 'finish', reason: 'stop' },
    ])
    expect(await collect(provider.stream(request('Find it')))).toEqual([
      { type: 'tool-call', id: 'c1', name: 'search', arguments: { q: 'Halifax' } },
      { type: 'finish', reason: 'tool-use' },
    ])
    expect(provider.requests.map(r => r.messages[0]?.content[0])).toEqual([
      { type: 'text', text: 'Hi' },
      { type: 'text', text: 'Find it' },
    ])
    expect(provider.remaining).toBe(0)
  })

  it('adds usage before the finish when it is given', () => {
    expect(FakeProvider.text('Hi', { usage: { inputTokens: 12, outputTokens: 1 } })).toEqual([
      { type: 'text-delta', text: 'Hi' },
      { type: 'usage', inputTokens: 12, outputTokens: 1 },
      { type: 'finish', reason: 'stop' },
    ])
  })

  it('makes an error answer, with the wait of a rate limit', () => {
    expect(FakeProvider.error('Rate limited', 2000)).toEqual([
      { type: 'error', message: 'Rate limited', retryAfterMs: 2000 },
      { type: 'finish', reason: 'error' },
    ])
  })

  it('answers from a function of the request', async () => {
    const provider = new FakeProvider([req => FakeProvider.text(`You said ${req.model}`)])
    const chunks = await collect(provider.stream(request('x')))
    const text = chunks.map(c => (c.type === 'text-delta' ? c.text : '')).join('')
    expect(text).toBe('You said fake-model')
  })

  it('fails when the script has no answer left', async () => {
    const provider = new FakeProvider([])
    await expect(collect(provider.stream(request('x')))).rejects.toThrow(
      'FakeProvider: no answer for request 1; the script has 0 answers',
    )
  })

  it('stops with an AbortError when the signal aborts', async () => {
    const provider = new FakeProvider([FakeProvider.text('one two three')])
    const controller = new AbortController()
    const chunks: ProviderChunk[] = []
    const run = async () => {
      for await (const chunk of provider.stream(request('x'), { signal: controller.signal })) {
        chunks.push(chunk)
        controller.abort()
      }
    }
    await expect(run()).rejects.toMatchObject({ name: 'AbortError' })
    expect(chunks).toEqual([{ type: 'text-delta', text: 'one' }])
  })
})
