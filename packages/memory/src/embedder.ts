// A small embedder with no model and no network (ADR 0070). It hashes each word of a text into
// a bucket of the vector, so texts with the same words point in a similar direction. Use it in
// tests and for a demo. It does not know synonyms: use a real embedding model for real recall.
import type { EmbeddingProvider } from '@foreman-ts/core'
import type { Embedder } from './types'

/** The words of a text: runs of letters and digits, in lower case. */
export function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

/** FNV-1a, 32 bits. */
function hash(word: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Checks that a value is a positive whole number. */
export function positiveInteger(value: number, what: string): number {
  if (!Number.isInteger(value) || value < 1)
    throw new RangeError(`${what} must be a positive whole number, not ${value}.`)
  return value
}

export interface HashEmbedderOptions {
  /** The length of each vector. Default 256. */
  dimensions?: number
}

export class HashEmbedder implements Embedder {
  readonly dimensions: number

  constructor(options: HashEmbedderOptions = {}) {
    this.dimensions = positiveInteger(options.dimensions ?? 256, 'dimensions')
  }

  async embed(texts: readonly string[]): Promise<number[][]> {
    return texts.map(text => {
      const vector = new Array<number>(this.dimensions).fill(0)
      for (const word of words(text)) {
        const h = hash(word)
        vector[h % this.dimensions] += h & 0x80000000 ? -1 : 1
      }
      const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0))
      return norm === 0 ? vector : vector.map(x => x / norm)
    })
  }
}

/** The cosine of the angle between two vectors: 1 for the same direction. 0 for a zero vector. */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length)
    throw new RangeError(`The vectors have different lengths: ${a.length} and ${b.length}.`)
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb)
}

export interface ProviderEmbedderOptions {
  /** A provider with an embeddings API: `OpenAIProvider` or `OllamaProvider`. */
  provider: EmbeddingProvider
  model: string
  /** The length of each vector of the model. A pgvector table needs it. */
  dimensions: number
  /**
   * Send `dimensions` in each request, for a model that can give shorter vectors
   * (`text-embedding-3-*`). Default true. Set it to false for a model with one size.
   */
  sendDimensions?: boolean
}

/** An embedder on the embeddings API of a provider. It checks the length of each vector. */
export function providerEmbedder(options: ProviderEmbedderOptions): Embedder {
  const dimensions = positiveInteger(options.dimensions, 'dimensions')
  return {
    dimensions,
    async embed(texts, embedOptions = {}) {
      if (texts.length === 0) return []
      const vectors = await options.provider.embed(
        {
          model: options.model,
          input: texts,
          ...(options.sendDimensions === false ? {} : { dimensions }),
        },
        embedOptions.signal ? { signal: embedOptions.signal } : {},
      )
      for (const vector of vectors)
        if (vector.length !== dimensions)
          throw new Error(
            `The model ${options.model} gave a vector of ${vector.length} dimensions, not ${dimensions}.`,
          )
      return vectors
    },
  }
}
