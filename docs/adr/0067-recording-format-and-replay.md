# 0067: The recording format and the replay provider

Status: accepted, 2026-12-04. Milestone M10. Decisions 25 and 28.

## Context

Decision 25 asks for session record and replay. Decision 28 says that the demo uses recorded
replays by default, so the format must be stable and written down. `RecordedFetch` in
test-support replays HTTP bodies of one provider format. `FakeProvider` replays a script of
chunks.

## Decision

- **The level.** A recording keeps the provider stream contract of `@foreman-ts/protocol`
  (`ProviderRequest`, `ProviderChunk`), not HTTP bodies. So one recording replays under each
  provider, and the replay needs no provider package.
- **The format, version 1.** One JSON document: `format: "foreman-recording"`, `version: 1`,
  `name`, `recordedAt`, `exchanges` (each: `provider`, `request`, `chunks`, and `aborted: true`
  when the signal stopped it), and `events` (the session events of `docs/protocol.md`).
  `stringifyRecording` writes it with a two-space indent. `parseRecording` checks each field, and
  each event with `parseEvent`. A change that breaks a reader makes version 2. The README of
  `@foreman-ts/evals` has the format, and `recordings/weather.json` is a sample that a test reads.
- **The recorder.** `SessionRecorder.provider(provider)` wraps a provider and keeps a copy of each
  request and chunk. `recorder.event` takes the session events, for `server.bridge.onEvent`.
- **The replay.** `ReplayProvider` gives the exchanges in order (`match: 'sequence'`), or the
  first unused exchange with an equal request (`match: 'request'`, the keys in order). With no
  exchange left, it gives an `error` chunk and `finish` with `error`, as the provider contract
  says. `chunkDelayMs` plays the chunks at a pace for the demo.

## Consequences

The demo and the evals replay a session with no network and no key. A recording does not
replay the session events into a server; the demo client can read them from `events`. The
sample recording is written by hand, not from a live account.
