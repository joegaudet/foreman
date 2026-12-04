# 0150: Tool-call repair in the WebLLM provider

Status: accepted, 2026-12-04. Wave 7, adapters.

## Context

ADR 0046 left the repair of open-model tool calls (ADR 0019) out of the WebLLM provider,
because `@foreman-ts/provider-openai` was not a dependency. The models that WebLLM runs are
open models, and they make the same errors.

## Decision

- `@foreman-ts/provider-webllm` depends on `@foreman-ts/provider-openai` (a workspace
  package) and uses its exported `TextToolCallScanner` and `repairArguments`. The two
  providers have one copy of the repair code.
- The repair is on when the request has tools. `repairToolCalls: false` turns it off. Without
  the repair, arguments that are not a JSON object give an `error` chunk, as before.
- A call that the model wrote in its text gets a random `call_` id, and the finish reason is
  `tool-use`.

## Consequences

The WebLLM bundle imports the repair module of `provider-openai`. The package has
`sideEffects: false`, so a bundler keeps only the repair code.
