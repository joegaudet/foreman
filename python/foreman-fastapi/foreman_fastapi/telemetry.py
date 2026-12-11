"""OpenTelemetry spans with no dependency (ADR 0065).

The host gives a tracer with the shape of the OpenTelemetry API: `start_as_current_span(name,
kind=..., attributes=...)` as a context manager, and spans with `set_attribute`, `set_status`
and `record_exception`. `opentelemetry.trace.get_tracer("foreman-fastapi")` is one. With no
tracer, the API makes no span.

The span names and the attribute names follow the GenAI and HTTP semantic conventions, as in
the Node server.

The trace context (ADR 0198) needs the `opentelemetry-api` package in the host. With the package,
the span of a request is a child of the span in the W3C `traceparent` header, and the span of the
turn that the request starts is a child of the span of the request, also in a new thread. With no
package, these functions do nothing.
"""

import contextlib

GEN_AI = {
    "operation_name": "gen_ai.operation.name",
    "agent_id": "gen_ai.agent.id",
    "agent_name": "gen_ai.agent.name",
    "conversation_id": "gen_ai.conversation.id",
    "request_model": "gen_ai.request.model",
    "turn_id": "foreman.turn.id",
    "turn_state": "foreman.turn.state",
    "error_type": "error.type",
    "provider_name": "gen_ai.provider.name",
    "input_tokens": "gen_ai.usage.input_tokens",
    "output_tokens": "gen_ai.usage.output_tokens",
    "tool_name": "gen_ai.tool.name",
    "tool_call_id": "gen_ai.tool.call.id",
    "tool_type": "gen_ai.tool.type",
}

INVOKE_AGENT = "invoke_agent"
CHAT = "chat"
EXECUTE_TOOL = "execute_tool"


def _span_kind(name):
    """The SpanKind of the OpenTelemetry API when it is installed, or else the name."""
    try:
        from opentelemetry.trace import SpanKind
    except ImportError:
        return name
    return getattr(SpanKind, name)


def _fail(span, message):
    """Marks a span as failed. The status needs the OpenTelemetry API; the attribute does not."""
    try:
        from opentelemetry.trace import Status, StatusCode
    except ImportError:
        return
    span.set_status(Status(StatusCode.ERROR, message))


class _NoSpan:
    def set_attribute(self, key, value):
        pass

    def set_status(self, status):
        pass

    def record_exception(self, error):
        pass


def current_context():
    """The current context, or None with no OpenTelemetry API. A turn that runs in a new thread
    starts in this context (see `span`)."""
    try:
        from opentelemetry import context
    except ImportError:
        return None
    return context.get_current()


def request_context(headers):
    """The context in which the span of a request starts, or None with no OpenTelemetry API.
    When the host has a current span (for example from its ASGI instrumentation), that context
    stays. If not, the context comes from the `traceparent` and `tracestate` headers, through
    the propagator of the host. `headers` is a mapping with lower-case names."""
    try:
        from opentelemetry import context, propagate, trace
    except ImportError:
        return None
    current = context.get_current()
    if trace.get_current_span(current).get_span_context().is_valid:
        return current
    return propagate.extract(headers, context=current)


def _origin(parent, link):
    """The context to attach for `parent` or `link`, and the arguments of the tracer. The
    tracer gets `links` only for a link, so a tracer with the shape of ADR 0065 is enough."""
    if link is not None:
        try:
            from opentelemetry import context, trace
        except ImportError:
            return None, {}
        origin = trace.get_current_span(link).get_span_context()
        return context.Context(), {"links": [trace.Link(origin)]} if origin.is_valid else {}
    return parent, {}


@contextlib.contextmanager
def _attached(target):
    """Makes `target` the current context of this thread. With None, nothing changes."""
    if target is None:
        yield
        return
    from opentelemetry import context

    token = context.attach(target)
    try:
        yield
    finally:
        context.detach(token)


@contextlib.contextmanager
def span(tracer, name, kind, attributes, parent=None, link=None):
    """A span of `tracer`, or a span that does nothing when `tracer` is None. `kind` is SERVER,
    CLIENT or INTERNAL. An exception records itself on the span with its type in `error.type`.
    `parent` is a context: the span is a child of its span, also in another thread. `link` is a
    context: the span starts a new trace and has a link to the span of `link`."""
    target, origin = _origin(parent, link)
    with _attached(target):
        if tracer is None:
            yield _NoSpan()
            return
        with tracer.start_as_current_span(name, kind=_span_kind(kind), attributes=attributes, **origin) as current:
            try:
                yield current
            except Exception as error:
                current.record_exception(error)
                current.set_attribute(GEN_AI["error_type"], type(error).__name__)
                _fail(current, str(error))
                raise


def end_http(current, status):
    """Adds the status of the answer to the span of a request."""
    current.set_attribute("http.response.status_code", status)
    if status >= 500:
        current.set_attribute(GEN_AI["error_type"], str(status))
        _fail(current, f"The answer has the status {status}.")
