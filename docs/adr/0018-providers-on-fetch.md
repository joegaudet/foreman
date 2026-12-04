# 0018: The providers use fetch and recorded streams

Status: accepted, 2026-12-04. Milestone M1.

## Context

The root has `@anthropic-ai/sdk` and `openai`. The providers must map to the contract of ADR
0013, run with no network and no key in tests, and run in a browser too.

## Decision

- **No SDK.** The three providers send the request with an injected `fetch` (the default is
  the global `fetch`) and read the stream themselves. The SDKs add a dependency and their own
  retry and error rules, and the mapping to the contract is short. The packages depend only on
  `@foreman-ts/core` and `@foreman-ts/protocol`.
- **Shared readers.** `@foreman-ts/core` has `readSse`, `readNdjson`, `HttpError` and
  `streamHttp` (one request, with the errors as chunks). `readSse` follows the SSE standard:
  an event that the stream cuts before its empty line is not given.
- **Recorded streams.** Each provider package has a `recordings/` folder with the bytes of
  answers (SSE, NDJSON, JSON). `RecordedFetch` in `@foreman-ts/test-support` gives them in
  small pieces and records each request. The recordings follow the documented formats of the
  APIs. They are not from live accounts. Live tests are for a later `test:live:providers`
  script.
- **Anthropic.** `x-api-key` and `anthropic-version: 2023-06-01`. `max_tokens` is required, so
  the default is 4096. `cache: true` becomes `cache_control` on the last block. Thinking
  blocks are not given to the turn.

## Consequences

The providers have no third-party dependency, so the lockfile changes only in its importers.
A change of an API format needs a new recording.
