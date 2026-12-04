import { describe, expect, it } from 'vitest'
import { HashEmbedder, InMemoryMemoryStore } from '@foreman-ts/memory'
import { memoryStoreContract } from '@foreman-ts/memory/contract'
import type { Embedder } from '@foreman-ts/memory'

describe('InMemoryMemoryStore', () => {
  for (const c of memoryStoreContract({
    create: async () => new InMemoryMemoryStore({ embedder: new HashEmbedder() }),
  }))
    it(c.name, c.run)

  it('embeds each text one time, in one call for each add', async () => {
    const calls: string[][] = []
    const inner = new HashEmbedder()
    const embedder: Embedder = {
      dimensions: inner.dimensions,
      embed: async texts => {
        calls.push([...texts])
        return inner.embed(texts)
      },
    }
    const store = new InMemoryMemoryStore({ embedder })
    await store.add([{ text: 'one' }, { text: 'two' }])
    await store.search('one')
    expect(calls).toEqual([['one', 'two'], ['one']])
  })

  it('refuses a vector of the wrong length from the embedder', async () => {
    const embedder: Embedder = { dimensions: 3, embed: async texts => texts.map(() => [1, 0]) }
    const store = new InMemoryMemoryStore({ embedder })
    await expect(store.add([{ text: 'one' }])).rejects.toThrow(/3/)
  })

  it('uses the injected clock and ids', async () => {
    const store = new InMemoryMemoryStore({
      embedder: new HashEmbedder(),
      clock: () => new Date('2026-12-04T10:00:00Z'),
      ids: () => 'fixed',
    })
    const [memory] = await store.add([{ text: 'one' }])
    expect(memory).toMatchObject({ id: 'fixed', createdAt: '2026-12-04T10:00:00.000Z' })
  })
})
