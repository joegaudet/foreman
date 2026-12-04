# 0015: The Provider and Agent contract of core

Status: accepted, 2026-12-04. Milestone M1.

## Context

ADR 0013 put the provider stream contract (`ProviderRequest`, `ProviderChunk`) in
`@foreman-ts/protocol`, and said that `@foreman-ts/core` defines the `Provider` interface on
it. The server (M3) and the agent adapters (M7) need to know how a provider gives errors and
usage, and what an agent gives while it runs a turn.

## Decision

- **Provider.** `stream(request, { signal })` gives an `AsyncIterable<ProviderChunk>`.
  `FakeProvider` has the same shape. The stream ends with a `finish` chunk.
- **Errors.** A provider gives an HTTP error, a network failure, an error event and a stream
  that stops early as an `error` chunk, then `finish` with the reason `error`. It throws only
  when the signal aborts (an `AbortError`).
- **Retry hint.** An `error` chunk with `retryAfterMs` is an error that the runner can try
  again: a rate limit (429), an overload (529), a server error (5xx), a network failure or a
  stream error. The value is the wait that the server asked for, or 0 when it asked for none.
  An error with no `retryAfterMs` (for example 401 or 404) is final.
- **Usage.** `inputTokens` is all the input of the request, with the cache reads and the cache
  writes in it. `cacheReadTokens` and `cacheWriteTokens` give the cache part. Anthropic counts
  them apart, so its provider adds them. `costOf` prices the new input, the cache reads and
  the cache writes apart.
- **Agent.** `run(input, { signal, approve, turn })` gives an `AsyncIterable<AgentEvent>`.
  The last event is `done` with the `TurnResult`. `LoopAgent` (a loop over a `Provider`) is
  the built-in agent. The adapters of M7 implement the same interface.
- **Agent events.** `machine` (a turn or tool-call machine event, with the event name and the
  arguments of the protocol, so the server adds the envelope and sends it over Dovetail),
  `text-delta` (with the message id, for `token.delta`), `tool-call`, `approval`,
  `tool-result`, `message` (each new message of the turn, with its id), `usage`, `summary`,
  `retry` and `done`.
- **Ids.** The message ids of a turn are `<turnId>-m1`, `<turnId>-m2`, and so on. A provider
  gives a random id (`call_` and 24 hex characters) to a tool call that has none, so the
  tool-call machine ids of a session do not repeat.

## Consequences

The server maps `AgentEvent`s to session events and keeps the `TurnResult`. A test checks that
each machine event of the runner passes `checkMachineEvent`.
