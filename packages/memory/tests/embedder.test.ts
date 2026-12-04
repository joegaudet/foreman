import { describe, expect, it } from 'vitest'
import { HashEmbedder, cosineSimilarity } from '@foreman-ts/memory'

describe('HashEmbedder', () => {
  it('gives vectors of the given length, with a length of 1', async () => {
    const embedder = new HashEmbedder({ dimensions: 32 })
    expect(embedder.dimensions).toBe(32)
    const [vector] = await embedder.embed(['Green tea in the morning'])
    expect(vector).toHaveLength(32)
    const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0))
    expect(norm).toBeCloseTo(1, 10)
  })

  it('gives the same vector for the same words, with no change for case and marks', async () => {
    const embedder = new HashEmbedder()
    const [a, b] = await embedder.embed(['Green tea!', 'green TEA'])
    expect(a).toEqual(b)
  })

  it('gives a higher similarity to texts with the same words', async () => {
    const embedder = new HashEmbedder()
    const [query, tea, dog] = await embedder.embed([
      'what tea does the user like',
      'The user likes green tea.',
      'The dog has the name Rex.',
    ])
    expect(cosineSimilarity(query, tea)).toBeGreaterThan(cosineSimilarity(query, dog))
  })

  it('gives a zero vector for a text with no words', async () => {
    const [vector] = await new HashEmbedder({ dimensions: 4 }).embed(['  ?! '])
    expect(vector).toEqual([0, 0, 0, 0])
  })

  it('refuses a length that is not a positive whole number', () => {
    expect(() => new HashEmbedder({ dimensions: 0 })).toThrow(RangeError)
  })
})

describe('cosineSimilarity', () => {
  it('gives 1 for the same direction, 0 for a right angle and for a zero vector', () => {
    expect(cosineSimilarity([1, 2], [2, 4])).toBeCloseTo(1, 10)
    expect(cosineSimilarity([1, 0], [0, 3])).toBe(0)
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0)
  })

  it('refuses vectors with different lengths', () => {
    expect(() => cosineSimilarity([1], [1, 2])).toThrow(RangeError)
  })
})
