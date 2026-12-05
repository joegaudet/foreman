// The Provider interface (ADR 0004, ADR 0013). A provider streams the answer of a model to one
// request as chunks of the provider stream contract of @foreman-ts/protocol. FakeProvider of
// @foreman-ts/test-support has the same shape.
import type { ProviderChunk, ProviderRequest } from '@foreman-ts/protocol'

export interface StreamOptions {
  /** Stops the request. The stream then throws an AbortError. */
  signal?: AbortSignal
}

/**
 * Streams model output for one request. A provider gives a `finish` chunk at the end. It
 * gives a failure of the model or of the HTTP request as an `error` chunk and then
 * `finish` with the reason `error`. It throws only when the signal aborts.
 */
export interface Provider {
  readonly name: string
  stream(request: ProviderRequest, options?: StreamOptions): AsyncIterable<ProviderChunk>
}

/** True when the error comes from an abort signal. */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')
}

/** A request for the embeddings of texts. */
export interface EmbeddingRequest {
  model: string
  input: readonly string[]
  /** The length of each vector, for a model that can give shorter vectors. */
  dimensions?: number
}

/**
 * A provider that turns texts into vectors (the memory of ADR 0070 uses it). The OpenAI and
 * Ollama providers implement it. The Anthropic API has no embeddings endpoint, so the
 * Anthropic provider does not.
 */
export interface EmbeddingProvider {
  readonly name: string
  /** One vector for each text, in the order of the input. Throws when the request fails. */
  embed(request: EmbeddingRequest, options?: StreamOptions): Promise<number[][]>
}

/** Checks the vectors of an embeddings answer: one list of numbers for each of `count` texts. */
export function checkEmbeddings(vectors: unknown, count: number): number[][] {
  const valid =
    Array.isArray(vectors) &&
    vectors.every(
      (vector: unknown) =>
        Array.isArray(vector) && vector.every((x: unknown) => typeof x === 'number'),
    )
  if (!valid) throw new Error('The embeddings answer has no list of vectors.')
  if (vectors.length !== count)
    throw new Error(`The embeddings answer has ${vectors.length} vectors for ${count} texts.`)
  return vectors as number[][]
}
