// OpenTelemetry for the server (ADR 0065). The server makes its spans with `@opentelemetry/api`:
// with no SDK in the process, each span is a no-op. The span names and the attribute names
// follow the GenAI and HTTP semantic conventions.
//
// - `invoke_agent <agent>`: one agent turn, from the start of the run to its end.
// - `chat <model>` and `execute_tool <tool>`: the turn runner of core makes them through a
//   `TurnTracer` that `turnTracer` gives, as children of the span of the turn.
// - `<method> <route>`: one HTTP request of the JSON:API.
import { SpanKind, SpanStatusCode, context, trace } from '@opentelemetry/api'
import type { Attributes, Span, Tracer } from '@opentelemetry/api'
import type { SpanAttributes, TraceSpan, TurnTracer } from '@foreman-ts/core'

/** The name of the tracer of the server. */
export const TRACER_NAME = '@foreman-ts/server'

/** The tracer of the global OpenTelemetry API. It is a no-op until the host adds an SDK. */
export function defaultTracer(): Tracer {
  return trace.getTracer(TRACER_NAME)
}

/** The attributes of core as OpenTelemetry attributes. */
export function otelAttributes(attributes: SpanAttributes): Attributes {
  const out: Attributes = {}
  for (const [key, value] of Object.entries(attributes))
    out[key] = typeof value === 'object' ? [...value] : value
  return out
}

/** A core `TraceSpan` on an OpenTelemetry span. */
export function traceSpan(span: Span): TraceSpan {
  return {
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
 * `base` attributes (for example the id of the conversation).
 */
export function turnTracer(tracer: Tracer, parent: Span, base: SpanAttributes = {}): TurnTracer {
  const parentContext = trace.setSpan(context.active(), parent)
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
      return traceSpan(span)
    },
  }
}
