# 0134: OpenTelemetry tests with the real packages in Ruby and Python

Status: accepted, 2026-12-04. Wave 7b (polyglot).

## Context

ADR 0065 tested the Ruby and Python spans with fake tracers. The built-in loop of ADR 0130
also makes model and tool spans.

## Decision

- The tests use the real API and SDK with an exporter in memory: the gems `opentelemetry-api`
  (`~> 1.4`) and `opentelemetry-sdk` (`~> 1.6`) in the development group of the
  `foreman-harness` Gemfile, and `opentelemetry-api` and `opentelemetry-sdk` (`>=1.27,<2`) in
  the `test` extra of `foreman-fastapi`. The gem and the package still do not need them.
- The loop makes `invoke_agent <agent>` for each agent turn, `chat <model>` (kind `client`,
  with the usage) for each model call and `execute_tool <tool>` for each tool run, as children
  of `invoke_agent`.
- A server span gets an error status only when the span takes a status.

## Consequences

CI installs the two gems and the two pip packages with the other test dependencies.
