// FakeProvider: a provider that streams answers from a script, for tests with no network and
// no keys (docs/plan.md, "Tests that need live services"). It implements the provider stream
// contract of @foreman-ts/protocol (ADR 0013).
import type { JsonObject, ProviderChunk, ProviderRequest } from '@foreman-ts/protocol'

/** One answer of the script: the chunks, or a function of the request that gives them. */
export type ScriptedAnswer =
  readonly ProviderChunk[] | ((request: ProviderRequest) => readonly ProviderChunk[])

export interface StreamOptions {
  signal?: AbortSignal
}

function abortError(): Error {
  const error = new Error('The operation was aborted')
  error.name = 'AbortError'
  return error
}

export class FakeProvider {
  readonly name = 'fake'
  /** Each request, in the order it came. */
  readonly requests: ProviderRequest[] = []
  #script: ScriptedAnswer[]
  #size: number

  constructor(script: readonly ScriptedAnswer[]) {
    this.#script = [...script]
    this.#size = script.length
  }

  /** The number of answers that the script has left. */
  get remaining(): number {
    return this.#script.length
  }

  /** Streams the next answer of the script. */
  async *stream(
    request: ProviderRequest,
    options: StreamOptions = {},
  ): AsyncGenerator<ProviderChunk> {
    this.requests.push(request)
    const answer = this.#script.shift()
    if (answer === undefined)
      throw new Error(
        `FakeProvider: no answer for request ${this.requests.length}; the script has ${this.#size} answers`,
      )
    const chunks = typeof answer === 'function' ? answer(request) : answer
    for (const chunk of chunks) {
      if (options.signal?.aborted) throw abortError()
      await Promise.resolve()
      yield chunk
    }
    if (options.signal?.aborted) throw abortError()
  }

  /** An answer of text: one delta for each word (with the space before it), then `stop`. */
  static text(
    text: string,
    options: { usage?: { inputTokens: number; outputTokens: number } } = {},
  ): ProviderChunk[] {
    const words = text.match(/\s*\S+/g) ?? []
    return [
      ...words.map((word): ProviderChunk => ({ type: 'text-delta', text: word })),
      ...(options.usage ? [{ type: 'usage' as const, ...options.usage }] : []),
      { type: 'finish', reason: 'stop' },
    ]
  }

  /** An answer with one tool call, then `tool-use`. */
  static toolCall(name: string, args: JsonObject, id = `call-${name}`): ProviderChunk[] {
    return [
      { type: 'tool-call', id, name, arguments: args },
      { type: 'finish', reason: 'tool-use' },
    ]
  }

  /** An answer that fails, as a provider error. `retryAfterMs` is the wait of a rate limit. */
  static error(message: string, retryAfterMs?: number): ProviderChunk[] {
    return [
      retryAfterMs === undefined
        ? { type: 'error', message }
        : { type: 'error', message, retryAfterMs },
      { type: 'finish', reason: 'error' },
    ]
  }
}
