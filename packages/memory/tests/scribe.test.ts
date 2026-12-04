import { describe, expect, it } from 'vitest'
import { HashEmbedder, cosineSimilarity } from '@foreman-ts/memory'
import { memoryStoreContract } from '@foreman-ts/memory/contract'
import { scribeMemoryStore } from '@foreman-ts/memory/scribe'
import type {
  ScribeClient,
  ScribeDocument,
  ScribeSearchOptions,
  ScribeSearchResult,
  ScribeSelector,
} from '@foreman-ts/memory/scribe'

/** A fake Scribe: it keeps the documents of each collection in memory and ranks them by words. */
class FakeScribe implements ScribeClient {
  readonly collections = new Map<string, Map<string, { doc: ScribeDocument; vector: number[] }>>()
  readonly calls: string[] = []
  #embedder = new HashEmbedder()

  #collection(name = 'default') {
    let docs = this.collections.get(name)
    if (!docs) this.collections.set(name, (docs = new Map()))
    return docs
  }

  #matches(doc: ScribeDocument, filter: Record<string, string> = {}) {
    return Object.entries(filter).every(([key, value]) => doc.metadata[key] === value)
  }

  async index(documents: ScribeDocument[], options: { collection?: string } = {}) {
    this.calls.push(`index ${options.collection} ${documents.length}`)
    const vectors = await this.#embedder.embed(documents.map(doc => doc.text))
    documents.forEach((doc, i) =>
      this.#collection(options.collection).set(doc.id, {
        doc: structuredClone(doc),
        vector: vectors[i],
      }),
    )
  }

  async search(query: string, options: ScribeSearchOptions): Promise<ScribeSearchResult[]> {
    this.calls.push(
      `search ${options.collection} ${options.limit} ${JSON.stringify(options.filter ?? {})}`,
    )
    const [vector] = await this.#embedder.embed([query])
    return [...this.#collection(options.collection).values()]
      .filter(entry => this.#matches(entry.doc, options.filter))
      .map(entry => ({
        ...structuredClone(entry.doc),
        score: cosineSimilarity(vector, entry.vector),
      }))
      .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))
      .slice(0, options.limit)
  }

  async delete(selector: ScribeSelector, options: { collection?: string } = {}) {
    const docs = this.#collection(options.collection)
    let count = 0
    for (const [id, entry] of docs)
      if (
        'ids' in selector ? selector.ids.includes(id) : this.#matches(entry.doc, selector.filter)
      ) {
        docs.delete(id)
        count++
      }
    return count
  }
}

describe('scribeMemoryStore', () => {
  for (const c of memoryStoreContract({
    create: async () => scribeMemoryStore({ client: new FakeScribe() }),
  }))
    it(c.name, c.run)

  it('keeps the scope, the time and the metadata in the metadata of the document', async () => {
    const client = new FakeScribe()
    const store = scribeMemoryStore({
      client,
      collection: 'mem',
      clock: () => new Date('2026-12-04T10:00:00Z'),
    })
    await store.add([{ id: 'a', text: 'green tea', scope: { user: 'u1' }, metadata: { k: 1 } }])
    expect(client.collections.get('mem')?.get('a')?.doc).toEqual({
      id: 'a',
      text: 'green tea',
      metadata: { user: 'u1', createdAt: '2026-12-04T10:00:00.000Z', metadata: { k: 1 } },
    })
  })

  it('sends the scope as the filter, in the collection of the store', async () => {
    const client = new FakeScribe()
    const store = scribeMemoryStore({ client })
    await store.search('  ', { scope: { user: 'u1' } })
    expect(client.calls).toEqual([])
    await store.add([{ text: 'tea' }])
    await store.search('tea', { scope: { user: 'u1', agent: 'a1' }, limit: 3 })
    expect(client.calls).toEqual([
      'index foreman-memories 1',
      'search foreman-memories 3 {"user":"u1","agent":"a1"}',
    ])
  })

  it('orders and cuts the results of a client that does not', async () => {
    const client: ScribeClient = {
      index: async () => undefined,
      delete: async () => 0,
      search: async () => [
        { id: 'b', text: 'b', score: 0.2, metadata: {} },
        { id: 'a', text: 'a', score: 0.9, metadata: {} },
        { id: 'c', text: 'c', score: 0.5 },
      ],
    }
    const hits = await scribeMemoryStore({ client }).search('x', { limit: 2 })
    expect(hits.map(hit => [hit.memory.id, hit.score])).toEqual([
      ['a', 0.9],
      ['c', 0.5],
    ])
    expect(hits[1].memory).toMatchObject({ scope: {}, metadata: {} })
  })
})
