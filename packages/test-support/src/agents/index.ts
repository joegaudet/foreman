// Fakes for the tests of the agent adapters (M7): bodies of recorded streams that stay open, as
// a remote agent that waits, and SSE bodies from JSON events.

function abortError(): Error {
  const error = new Error('The operation was aborted')
  error.name = 'AbortError'
  return error
}

/**
 * A body that gives the bytes, then stays open until the signal aborts. It is the remote side
 * of the `cancel` scenario of the agent contract suite: the agent streams some text, then
 * waits.
 */
export function heldStream(
  body: string | Uint8Array,
  signal?: AbortSignal | null,
): ReadableStream<Uint8Array> {
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      if (signal?.aborted) controller.error(abortError())
      signal?.addEventListener('abort', () => controller.error(abortError()), { once: true })
    },
  })
}

/** A Response with a body that stays open until the signal aborts (see `heldStream`). */
export function heldResponse(
  body: string | Uint8Array,
  signal?: AbortSignal | null,
  init: ResponseInit = {},
): Response {
  return new Response(heldStream(body, signal), init)
}

/** The SSE text of JSON events: one `data:` line and an empty line for each event. */
export function sseOf(events: readonly unknown[], options: { event?: string } = {}): string {
  const name = options.event === undefined ? '' : `event: ${options.event}\n`
  return events.map(event => `${name}data: ${JSON.stringify(event)}\n\n`).join('')
}
