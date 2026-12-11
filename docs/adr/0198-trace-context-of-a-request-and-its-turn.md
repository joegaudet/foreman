# 0198: The trace context of a request and of its agent turn

Status: proposed, 2026-12-11. Extends ADR 0065 and ADR 0134. Changes the first part of ADR 0127:
the `invoke_agent` span of the turn that a request starts is a child of the span of the
request, not a root with a link. This change to ADR 0127 needs the agreement of the maintainer.

## Context

ADR 0065 gave the three servers the spans `<method> <route>`, `invoke_agent <agent>`,
`chat <model>` and `execute_tool <tool>`. Three gaps stayed:

- No server read the W3C `traceparent` header. The span of a request started a new trace, unless
  an HTTP instrumentation of the host had set the active context.
- The span of the turn was the root of a second trace. The Node server gave it a link to the
  span of the request (ADR 0127), because the run can end long after the request. The Ruby and
  Python loops run the turn in a new thread, where the context of the request is lost, and
  they gave no link.
- In the Node server, a `chat` or `execute_tool` span was not the active span while the
  provider or the tool ran. So the span of an outgoing `fetch` (model provider, webhook, MCP)
  was not its child.

Thus a trace that starts in the browser stopped at the server. It did not reach the model and
tool spans.

## Decision

- **The header.** Each server reads `traceparent` and `tracestate` with the propagation of the
  OpenTelemetry API of its language: `propagation.extract` in Node, `OpenTelemetry.propagation`
  in Ruby, `opentelemetry.propagate` in Python. The span of the request is a child of the span
  in the header. When the host already has an active span (for example from its HTTP, Rack or
  ASGI instrumentation), that span stays the parent and Foreman does not read the header: the
  instrumentation read it before. A request with no header, or with a header that the
  propagator refuses, starts a new trace as before.
- **The turn that a request starts: a child.** `POST /foreman/turns` starts the run of the turn
  before it answers. The `invoke_agent` span of that turn starts in the context of the request,
  so it is a child of the span of the request, in the same trace. It has no link. The run
  usually ends after the answer, so this child span ends after its parent. OpenTelemetry
  allows this, and a link alone (ADR 0127) keeps the model and tool spans out of the trace of
  the browser.
- **A turn that starts after its request: a link.** In a multi-agent turn, the turn of each next
  agent starts when the turn before it ends. That is after the answer of the request. Its
  `invoke_agent` span is the root of a new trace and has a link to the span of the request.
  The rule is the same in the three servers, also when a test runs the turns in the request.
- **Node.** `requestContext(headers)` gives the context of a request. The Hono middleware starts
  the span in it and runs the handlers with the span as the active span. `AgentTurnOptions` gets
  `parent` (a `Context`); the HTTP API gives the context of the request. `link` stays for a
  host that starts a turn outside a request: with no `parent`, each turn has the link, as
  before. The runtime runs the turn with `invoke_agent` as the active span.
- **The active span in core.** `TraceSpan` gets an optional `run(work)`: it runs `work` while
  the span is the active span of the host. Core still has no OpenTelemetry dependency. The
  runner calls the provider and each step of its stream through `iterateInSpan`, and each tool
  through `runInSpan`. The server makes `run` with `context.with`. In the `runTurn` seam, the
  runtime runs the tool in its `execute_tool` span in the same way.
- **Ruby and Python.** No new gem or pip package (as ADR 0065). The trace context is an optional
  integration: it works when the host has `opentelemetry-api`, and does nothing with no API.
  `Telemetry.request_context` / `telemetry.request_context` reads the header. `Runtime#start`
  keeps the current context and gives it to the thread of the turn: the span starts in that
  context (Ruby `Context.with_current`, Python `context.attach` and `detach`). The tracer still
  needs only the shape of ADR 0065; it gets `links` only for the turn of a next agent.
  `in_span` and `start_as_current_span` already make each span the current span, so the `chat`
  and `execute_tool` spans of these loops were active before this ADR.
- **What the host must register.** The API alone does nothing. The header needs a propagator (in
  Node and Ruby, the SDK registers the W3C one; the Python API has it by default). The active
  span in Node needs a context manager (`AsyncLocalStorage`), which the SDK registers. An
  outgoing request gets a span only when the host has an instrumentation of `fetch` or of its
  HTTP client.

## Consequences

One trace goes from the span of the browser to the request, the agent turn, each model request
and each tool run. A host that looked for the link on the first `invoke_agent` span must read
the parent. A `TurnTracer` of a host with no `run` works as before. The tests use the real SDK
tracer with an exporter in memory. The Node tests have a small W3C propagator and a context
manager on `AsyncLocalStorage`, because `@foreman-ts/server` has no SDK package for them; the
Ruby and Python tests use the propagator of the API package.

Not in this ADR: spans in the browser packages (`@foreman-ts/ember`, voice, WebLLM, the
inspector), the trace context on Dovetail session events and on the round trip of a client
tool, the `run_turn` hook of a host that runs the turn in its own thread, and the attributes of
the spans.
