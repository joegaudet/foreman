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
