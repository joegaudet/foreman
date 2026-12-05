// The session recorder (ADR 0067). It wraps each provider of a session, keeps each request and
// the chunks of its answer, and keeps the session events that the host gives it. `recording()`
// gives the recording in the format of `recording.ts`.
import type { Provider, StreamOptions } from '@foreman-ts/core'
import { isAbortError } from '@foreman-ts/core'
import type { ProviderChunk, ProviderRequest, SessionEvent } from '@foreman-ts/protocol'
import { RECORDING_FORMAT } from './recording'
import type { RecordedExchange, Recording } from './recording'

export interface SessionRecorderOptions {
  /** The name of the recording, for example the name of the eval case or of the demo. */
  name: string
  /** The time of the start of the recording. Default: the system clock. */
  clock?: () => Date
}

export class SessionRecorder {
  readonly name: string
  readonly #recordedAt: string
  readonly #exchanges: RecordedExchange[] = []
  readonly #events: SessionEvent[] = []

  constructor(options: SessionRecorderOptions) {
    this.name = options.name
    this.#recordedAt = (options.clock ?? (() => new Date()))().toISOString()
  }

  /**
   * A provider that sends each request to `provider` and records it with the chunks of the
   * answer. Give it to the agent in place of `provider`.
   */
  provider(provider: Provider): Provider {
    const exchanges = this.#exchanges
    return {
      name: provider.name,
      async *stream(request: ProviderRequest, options?: StreamOptions) {
        const exchange: RecordedExchange = {
          provider: provider.name,
          request: structuredClone(request),
          chunks: [],
        }
        exchanges.push(exchange)
        try {
          for await (const chunk of provider.stream(request, options)) {
            exchange.chunks.push(structuredClone<ProviderChunk>(chunk))
            yield chunk
          }
        } catch (error) {
          if (isAbortError(error)) exchange.aborted = true
          throw error
        }
      },
    }
  }

  /**
   * Keeps one session event. Give it to the bridge of the server:
   * `server.bridge.onEvent(recorder.event)`.
   */
  readonly event = (event: SessionEvent): void => {
    this.#events.push(structuredClone(event))
  }

  /** The recording so far. */
  recording(): Recording {
    return {
      format: RECORDING_FORMAT,
      version: 1,
      name: this.name,
      recordedAt: this.#recordedAt,
      exchanges: structuredClone(this.#exchanges),
      events: structuredClone(this.#events),
    }
  }
}
