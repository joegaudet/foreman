# 0060: The packages of wave 5

Status: accepted, 2026-12-04. Milestone M10. Decisions 24, 25 and 26.

## Context

M10 adds the inspector, OpenTelemetry spans, the evals, cost tracking, retrieval memory, the
optional Benchdog Authz adapter and the optional Scribe adapter. The package table of the plan
has `inspector`, `evals` and `authz-benchdog`, but no package for retrieval memory. On
2026-12-04, `npm view` did not find `@benchdog-ts/authz` or `@scribe-ts/*`.

## Decision

- **`@foreman-ts/memory`.** A new package has the retrieval memory: the memory store contract,
  a store in memory, a store on pgvector (`pg`, tested on PGlite with its `vector` extension),
  and the Scribe adapter in the subpath `@foreman-ts/memory/scribe`. It depends on
  `@foreman-ts/core` and `@foreman-ts/protocol`.
- **`@foreman-ts/inspector`.** A v2 Ember addon, built as `@foreman-ts/ember` is built. It
  depends on `@foreman-ts/ember` and reads the client state of a session. Its harnesses are in
  `@foreman-ts/test-support` (`src/inspector/`).
- **`@foreman-ts/evals`.** It depends on `@foreman-ts/core` and `@foreman-ts/protocol`.
- **`@foreman-ts/authz-benchdog`.** It depends on `@foreman-ts/server` for the type of the
  `authorize` hook.
- **No vendor link for Benchdog and Scribe.** The adapters take the Benchdog Authz object and
  the Scribe client by injection, on a structural type, as the agent SDK adapters do (ADR
  0044). They add no dependency on a package that is not on npm.
- **OpenTelemetry.** `@foreman-ts/server` depends on `@opentelemetry/api`. The tests use
  `@opentelemetry/sdk-trace` with an exporter in memory.

## Consequences

The scaffold commit adds the four packages, their project references, the server dependency
and the lockfile. The agents of wave 5 write the code. When Benchdog Authz or Scribe is on npm,
the adapters can check their structural types against the real package.
