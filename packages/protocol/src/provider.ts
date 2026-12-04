// The provider stream contract (ADR 0013). A provider streams the answer of a model to one
// request as chunks. `@foreman-ts/core` defines the `Provider` interface on these types, and
// `FakeProvider` (test-support) and the recorded streams use them too.
import type { JsonObject } from './json'

/** A block of the system prompt. `cache` puts a cache breakpoint after the block (ADR 0009). */
export interface SystemBlock {
  text: string
  cache?: boolean
}

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'tool-call'; id: string; name: string; arguments: JsonObject }
  | { type: 'tool-result'; id: string; result: string; isError?: boolean }
  | { type: 'image'; mediaType: string; data: string }
  /** The thinking of the model. Send it back unchanged: the provider checks the signature. */
  | { type: 'thinking'; text: string; signature: string }

export interface ProviderMessage {
  role: 'user' | 'assistant'
  content: ContentPart[]
  /** Puts a cache breakpoint after this message. */
  cache?: boolean
}

export interface ProviderTool {
  name: string
  description: string
  /** The JSON Schema of the arguments. */
  inputSchema: JsonObject
}

/** One request to a model. */
export interface ProviderRequest {
  model: string
  system?: SystemBlock[]
  messages: ProviderMessage[]
  tools?: ProviderTool[]
  maxTokens?: number
  temperature?: number
}

export const FINISH_REASONS = ['stop', 'tool-use', 'max-tokens', 'cancelled', 'error'] as const
export type FinishReason = (typeof FINISH_REASONS)[number]

/** Token counts of one request. */
export interface Usage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
}

/** One chunk of the answer of a model. */
export type ProviderChunk =
  | { type: 'text-delta'; text: string }
  /** A piece of the text of a thinking block. */
  | { type: 'thinking-delta'; text: string }
  /** The signature of a thinking block. It comes after the text of the block, and ends it. */
  | { type: 'thinking-signature'; signature: string }
  | { type: 'tool-call'; id: string; name: string; arguments: JsonObject }
  | ({ type: 'usage' } & Usage)
  | { type: 'finish'; reason: FinishReason }
  | { type: 'error'; message: string; retryAfterMs?: number }

export const PROVIDER_CHUNK_TYPES = [
  'text-delta',
  'thinking-delta',
  'thinking-signature',
  'tool-call',
  'usage',
  'finish',
  'error',
] as const satisfies readonly ProviderChunk['type'][]
