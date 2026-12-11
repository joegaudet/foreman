// OpenTelemetry for the server (ADR 0065). The server makes its spans with `@opentelemetry/api`:
// with no SDK in the process, each span is a no-op. The span names and the attribute names
// follow the GenAI and HTTP semantic conventions.
//
// - `invoke_agent <agent>`: one agent turn, from the start of the run to its end.
// - `chat <model>` and `execute_tool <tool>`: the turn runner of core makes them through a
//   `TurnTracer` that `turnTracer` gives, as children of the span of the turn.
// - `<method> <route>`: one HTTP request of the JSON:API.
//
// The trace context (ADR 0198): the span of a request is a child of the span in the W3C
// `traceparent` header, the span of the turn that the request starts is a child of the span of
// the request, and the `chat` and `execute_tool` spans are the active span while their work
// runs. The header needs a propagator and the active span needs a context manager: the SDK of
// the host registers them. With none, each call here does nothing.
import { SpanKind, SpanStatusCode, context, propagation, trace } from '@opentelemetry/api'
import type {
  Attributes,
  Context,
  Span,
  SpanContext,
  TextMapGetter,
  Tracer,
} from '@opentelemetry/api'
import type { SpanAttributes, TraceSpan, TurnTracer } from '@foreman-ts/core'

/** The name of the tracer of the server. */
export const TRACER_NAME = '@foreman-ts/server'

/** The tracer of the global OpenTelemetry API. It is a no-op until the host adds an SDK. */
export function defaultTracer(): Tracer {
  return trace.getTracer(TRACER_NAME)
}

const headersGetter: TextMapGetter<Headers> = {
  keys: headers => [...headers.keys()],
  get: (headers, key) => headers.get(key) ?? undefined,
}

/**
 * The context in which the span of a request starts (ADR 0198). When the host has an active
 * span (for example from its HTTP instrumentation), that context stays. If not, the context
 * comes from the `traceparent` and `tracestate` headers, through the propagator of the host.
 */
export function requestContext(headers: Headers): Context {
  const active = context.active()
  if (trace.getSpanContext(active) !== undefined) return active
  return propagation.extract(active, headers, headersGetter)
}

/** The context of the span of a turn (ADR 0198): the parent of the span, or a link from it. */
export interface TurnOrigin {
  /** The context of the request that starts the turn. */
  parent?: Context
  /** A span to which each turn has a link, when there is no `parent`. */
  link?: SpanContext
  /** True for a turn that starts after its request: the span starts a new trace. */
  root?: boolean
}

/** The attributes of core as OpenTelemetry attributes. */
export function otelAttributes(attributes: SpanAttributes): Attributes {
  const out: Attributes = {}
  for (const [key, value] of Object.entries(attributes))
    out[key] = typeof value === 'object' ? [...value] : value
  return out
}

/**
 * A core `TraceSpan` on an OpenTelemetry span. `run` makes the span the active span of
 * `parent` (default: the active context) while the work runs.
 */
export function traceSpan(span: Span, parent?: Context): TraceSpan {
  return {
    run: work => context.with(trace.setSpan(parent ?? context.active(), span), work),
    setAttributes: attributes => {
      span.setAttributes(otelAttributes(attributes))
    },
    fail: message => {
      span.setStatus({ code: SpanStatusCode.ERROR, message })
    },
    end: () => {
      span.end()
    },
  }
}

/**
 * A `TurnTracer` for the turn runner of core. Each span is a child of `parent`, and has the
 * `base` attributes (for example the id of the conversation). `within` is the context in
 * which `parent` started (default: the active context).
 */
export function turnTracer(
  tracer: Tracer,
  parent: Span,
  base: SpanAttributes = {},
  within: Context = context.active(),
): TurnTracer {
  const parentContext = trace.setSpan(within, parent)
  return {
    startSpan(name, options) {
      const span = tracer.startSpan(
        name,
        {
          kind: options.kind === 'client' ? SpanKind.CLIENT : SpanKind.INTERNAL,
          attributes: otelAttributes({ ...base, ...options.attributes }),
        },
        parentContext,
      )
      return traceSpan(span, parentContext)
    },
  }
}
