# 0112: Embeddings on providers

Status: accepted, 2026-12-04. Wave 7, loop.

## Context

The memory stores on vectors need an `Embedder` (ADR 0070). Before wave 7 the only one was
`HashEmbedder`, which does not know meaning. The providers had no embeddings API.

## Decision

- `@foreman-ts/core` has an optional interface, `EmbeddingProvider`:
  `embed({ model, input, dimensions? }, { signal })` gives one vector for each text, in the
  order of the input. It throws an `HttpError` when the request fails (an embedding is not a
  stream, so it does not use error chunks). `checkEmbeddings` checks the shape and the count
  of the vectors.
- `OpenAIProvider` implements it with `POST {baseURL}/embeddings` (`encoding_format: float`).
  So each OpenAI-compatible endpoint with that route works too. The answer is sorted by
  `index`.
- `OllamaProvider` implements it with `POST /api/embed`, with the `keepAlive` option.
- `AnthropicProvider` does not implement it: the Anthropic API has no embeddings endpoint. The
  README says so.
- `providerEmbedder({ provider, model, dimensions })` in `@foreman-ts/memory` makes an
  `Embedder`. `dimensions` is required, because a pgvector table needs it before the first
  vector. The embedder sends `dimensions` in each request (`sendDimensions: false` turns that
  off for a model with one size) and throws when a vector has another length.

## Consequences

A host with only an Anthropic key must use another provider or `HashEmbedder` for the memory.
The cost of embedding requests is not counted in the budgets.
