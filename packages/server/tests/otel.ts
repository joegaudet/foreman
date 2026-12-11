// The parts of an OpenTelemetry SDK that the trace context tests need (ADR 0198): a W3C
// `traceparent` propagator and a context manager on `AsyncLocalStorage`. A host gets them from
// its SDK. The tests have them here, so the server needs no SDK package.
import { AsyncLocalStorage } from 'node:async_hooks'
import { ROOT_CONTEXT, TraceFlags, context, propagation, trace } from '@opentelemetry/api'
import type { Context, ContextManager, TextMapPropagator } from '@opentelemetry/api'

const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/

/** Reads and writes the `traceparent` header of W3C Trace Context. */
export const w3cPropagator: TextMapPropagator = {
  inject(active, carrier, setter) {
    const span = trace.getSpanContext(active)
    if (span === undefined) return
    const flags = span.traceFlags.toString(16).padStart(2, '0')
    setter.set(carrier, 'traceparent', `00-${span.traceId}-${span.spanId}-${flags}`)
  },
  extract(active, carrier, getter) {
    const header = getter.get(carrier, 'traceparent')
    const match = TRACEPARENT.exec(typeof header === 'string' ? header : '')
    if (match === null) return active
    return trace.setSpanContext(active, {
      traceId: match[1] ?? '',
      spanId: match[2] ?? '',
      traceFlags: match[3] === '01' ? TraceFlags.SAMPLED : TraceFlags.NONE,
      isRemote: true,
    })
  },
  fields: () => ['traceparent'],
}

/** A context manager that keeps the active context in an `AsyncLocalStorage`. */
export class AsyncContextManager implements ContextManager {
  readonly #storage = new AsyncLocalStorage<Context>()

  active(): Context {
    return this.#storage.getStore() ?? ROOT_CONTEXT
  }

  with<A extends unknown[], F extends (...args: A) => ReturnType<F>>(
    active: Context,
    fn: F,
    thisArg?: ThisParameterType<F>,
    ...args: A
  ): ReturnType<F> {
    return this.#storage.run(active, () => fn.call(thisArg, ...args))
  }

  bind<T>(_active: Context, target: T): T {
    return target
  }

  enable(): this {
    return this
  }

  disable(): this {
    this.#storage.disable()
    return this
  }
}

/** Registers the propagator, and the context manager when `manager` is true. */
export function registerPropagation(options: { manager?: boolean } = {}): void {
  propagation.setGlobalPropagator(w3cPropagator)
  if (options.manager === true) context.setGlobalContextManager(new AsyncContextManager())
}

/** Removes what `registerPropagation` registered. */
export function resetPropagation(): void {
  propagation.disable()
  context.disable()
}

/** The id of the active span, or undefined. */
export const activeSpanId = (): string | undefined => trace.getActiveSpan()?.spanContext().spanId
