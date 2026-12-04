# 0046: The WebLLM provider

Status: accepted, 2026-12-04. Milestone M7.

## Context

ADR 0004 asks for WebLLM in the browser as a `Provider`. `@mlc-ai/web-llm` 0.2.89 has an
OpenAI-style `chat.completions.create` with streaming, and `interruptGenerate()`. A test cannot
load a model (no GPU).

## Decision

- `WebLLMProvider` takes an engine, or a loader that runs one time. The app chooses the model,
  the worker and the progress UI. The package imports only types of `@mlc-ai/web-llm`.
- The request maps to the OpenAI chat format of WebLLM: one system message, tool messages,
  image data URLs, `stream_options.include_usage`.
- The pieces of a tool call are joined and given at the end of the stream. A call with no id
  gets a random `call_` id (ADR 0015). Arguments that are not a JSON object give an `error`
  chunk.
- An error of the engine is an `error` chunk. The signal calls `interruptGenerate()`, and the
  stream throws an `AbortError`.
- The package does not use `@foreman-ts/provider-openai`, because that is not a dependency.

## Consequences

The tests use a fake engine and recorded chunks; they are not from a live engine. The repair of
open-model tool calls (ADR 0019) is not in this provider.
