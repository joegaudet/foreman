"""OpenTelemetry spans with no dependency (ADR 0065).

The host gives a tracer with the shape of the OpenTelemetry API: `start_as_current_span(name,
kind=..., attributes=...)` as a context manager, and spans with `set_attribute`, `set_status`
and `record_exception`. `opentelemetry.trace.get_tracer("foreman-fastapi")` is one. With no
tracer, the API makes no span.

The span names and the attribute names follow the GenAI and HTTP semantic conventions, as in
the Node server.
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


@contextlib.contextmanager
def span(tracer, name, kind, attributes):
    """A span of `tracer`, or a span that does nothing when `tracer` is None. `kind` is SERVER,
    CLIENT or INTERNAL. An exception records itself on the span with its type in `error.type`."""
    if tracer is None:
        yield _NoSpan()
        return
    with tracer.start_as_current_span(name, kind=_span_kind(kind), attributes=attributes) as current:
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
