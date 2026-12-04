# 0065: OpenTelemetry GenAI spans in the three servers

Status: accepted, 2026-12-04. Milestone M10. Decision 25.

## Context

Decision 25 asks for OpenTelemetry GenAI spans in all servers. The agent loop is in
`@foreman-ts/core`, which has no Node API and no OpenTelemetry dependency. The Ruby gem and the
FastAPI package have no agent loop: `run_turn` is a host hook (ADR 0050). A new gem or pip
package must also be installed on CI.

## Decision

- **A tracer seam in core.** Core defines `TurnTracer` (`startSpan(name, { kind, attributes })`)
  and `TraceSpan` (`setAttributes`, `fail`, `end`), with no dependency. `RunOptions.tracer` gives
  it to the turn runner. The runner makes `chat <model>` (kind `client`) for each request,
  also for each retry, and `execute_tool <tool>` (kind `internal`) for each tool run. `GEN_AI`
  has the attribute names.
- **The names.** The names come from `@opentelemetry/semantic-conventions` 1.45:
  `gen_ai.operation.name` (`chat`, `execute_tool`, `invoke_agent`), `gen_ai.provider.name` (the
  `name` of the provider), `gen_ai.request.model`, `gen_ai.request.max_tokens`,
  `gen_ai.request.temperature`, `gen_ai.response.finish_reasons`, `gen_ai.usage.input_tokens`,
  `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens`,
  `gen_ai.usage.cache_creation.input_tokens`, `gen_ai.agent.name`, `gen_ai.agent.id`,
  `gen_ai.conversation.id` (the session id), `gen_ai.tool.name`, `gen_ai.tool.call.id`,
  `gen_ai.tool.type`, and `error.type`. The conventions have no cost attribute, so Foreman adds
  `foreman.cost_usd`, `foreman.turn.id`, `foreman.turn.state`, `foreman.resource.type` and
  `foreman.tool.execution`. The HTTP spans use `http.request.method`, `http.route`, `url.path`
  and `http.response.status_code`. `gen_ai.usage.input_tokens` includes the cache tokens, as
  `Usage.inputTokens` does (ADR 0015).
- **The Node server.** The option `tracer` is an OpenTelemetry `Tracer`; the default is
  `trace.getTracer('@foreman-ts/server')`, a no-op with no SDK. The runtime makes
  `invoke_agent <agent>` for each agent turn, and gives core a `TurnTracer` whose spans are
  children of it (with `trace.setSpan`, so no context manager is needed). In the `runTurn` seam,
  the runtime makes the `execute_tool` spans. A Hono middleware makes `<method> <route>` (kind
  `server`) for each request of the JSON:API. The run goes on after the answer of
  `POST /foreman/turns`, so `invoke_agent` is the root of its own trace.
- **Ruby and Python.** No new gem or pip package. The host gives a tracer with the shape of the
  OpenTelemetry API: Ruby `in_span(name, attributes:, kind:)`, Python
  `start_as_current_span(name, kind=, attributes=)`. The API makes a server span for each request
  and an `invoke_agent` span around the `run_turn` hook, with the same names. Python uses
  `SpanKind` and `Status` of `opentelemetry-api` only when it is installed. With no tracer, there
  is no span.

## Consequences

A host that registers an OpenTelemetry SDK gets the spans with no other change. The Ruby and
Python `invoke_agent` span covers only the call of the hook; a hook that runs in the background
makes its own model and tool spans. The tests use `@opentelemetry/sdk-trace` with an exporter in
memory (Node) and fake tracers (Ruby, Python).
