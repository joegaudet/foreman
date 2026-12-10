import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { EmbeddingProvider } from '@foreman-ts/core'
import { RecordedFetch } from '@foreman-ts/test-support'
import { OllamaProvider } from '../src/index.ts'

const recording = (name: string) =>
  readFileSync(new URL(`../recordings/${name}`, import.meta.url), 'utf8')

describe('OllamaProvider.embed', () => {
  it('posts to /api/embed with the keep-alive, and gives the vectors', async () => {
    const recorded = new RecordedFetch([{ body: recording('embed.json'), chunkSize: 7 }])
    const provider: EmbeddingProvider = new OllamaProvider({
      fetch: recorded.fetch,
      keepAlive: '10m',
    })
    expect(
      await provider.embed({ model: 'nomic-embed-text', input: ['green tea', 'a dog'] }),
    ).toEqual([
      [0.1, 0.2, -0.3],
      [0.5, -0.25, 0.125],
    ])
    expect(recorded.requests).toEqual([
      {
        url: 'http://localhost:11434/api/embed',
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: { model: 'nomic-embed-text', input: ['green tea', 'a dog'], keep_alive: '10m' },
      },
    ])
  })

  it('sends the dimensions when the request has them', async () => {
    const recorded = new RecordedFetch([{ body: recording('embed.json') }])
    const provider = new OllamaProvider({ fetch: recorded.fetch })
    await provider.embed({ model: 'm', input: ['a', 'b'], dimensions: 3 })
    expect(recorded.requests[0].body).toEqual({ model: 'm', input: ['a', 'b'], dimensions: 3 })
  })

  it('throws the error of the server', async () => {
    const recorded = new RecordedFetch([{ body: recording('model-not-found.json'), status: 404 }])
    const provider = new OllamaProvider({ fetch: recorded.fetch })
    await expect(provider.embed({ model: 'llama9', input: ['x'] })).rejects.toThrow(
      'HTTP 404: model "llama9" not found, try pulling it first',
    )
  })
})
