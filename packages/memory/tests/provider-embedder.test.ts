import { describe, expect, it } from 'vitest'
import type { EmbeddingProvider, EmbeddingRequest } from '@foreman-ts/core'
import { InMemoryMemoryStore, providerEmbedder } from '@foreman-ts/memory'

function fake(vectors: (texts: readonly string[]) => number[][]) {
  const requests: EmbeddingRequest[] = []
  const provider: EmbeddingProvider = {
    name: 'fake',
    embed: async request => {
      requests.push(request)
      return vectors(request.input)
    },
  }
  return { provider, requests }
}

describe('providerEmbedder', () => {
  it('embeds with the model and the dimensions of the provider', async () => {
    const { provider, requests } = fake(texts => texts.map(text => [text.length, 1]))
    const embedder = providerEmbedder({ provider, model: 'text-embedding-3-small', dimensions: 2 })
    expect(embedder.dimensions).toBe(2)
    expect(await embedder.embed(['tea', 'a dog'])).toEqual([
      [3, 1],
      [5, 1],
    ])
    expect(requests).toEqual([
      { model: 'text-embedding-3-small', input: ['tea', 'a dog'], dimensions: 2 },
    ])
  })

  it('leaves out the dimensions of the request when asked (a model with a fixed size)', async () => {
    const { provider, requests } = fake(texts => texts.map(() => [0, 1]))
    const embedder = providerEmbedder({
      provider,
      model: 'nomic',
      dimensions: 2,
      sendDimensions: false,
    })
    await embedder.embed(['x'])
    expect(requests).toEqual([{ model: 'nomic', input: ['x'] }])
  })

  it('makes no request for no texts', async () => {
    const { provider, requests } = fake(() => [])
    expect(await providerEmbedder({ provider, model: 'm', dimensions: 2 }).embed([])).toEqual([])
    expect(requests).toEqual([])
  })

  it('throws when a vector does not have the dimensions', async () => {
    const { provider } = fake(texts => texts.map(() => [1, 2, 3]))
    await expect(
      providerEmbedder({ provider, model: 'm', dimensions: 2 }).embed(['x']),
    ).rejects.toThrow('The model m gave a vector of 3 dimensions, not 2.')
  })

  it('is the embedder of a memory store', async () => {
    const { provider } = fake(texts => texts.map(text => (text.includes('tea') ? [1, 0] : [0, 1])))
    const store = new InMemoryMemoryStore({
      embedder: providerEmbedder({ provider, model: 'm', dimensions: 2 }),
    })
    await store.add([
      { id: 'tea', text: 'green tea' },
      { id: 'dog', text: 'a dog' },
    ])
    expect((await store.search('tea please', { limit: 1 })).map(hit => hit.memory.id)).toEqual([
      'tea',
    ])
  })
})
