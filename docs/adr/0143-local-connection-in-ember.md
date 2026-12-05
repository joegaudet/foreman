# 0143: LocalConnection is in @foreman-ts/ember

Status: accepted, 2026-12-04. Wave 7b, `ember`. It changes ADR 0075.

## Decision

`LocalConnection` (the browser-only connection of decision 4) moves from
`docs-app/app/demo/local-connection.ts` to `packages/ember/src/chat/local-connection.ts`, and
`@foreman-ts/ember` exports it and `LocalConnectionOptions`. The demo imports it from the
package. The code does not change. It imports only types of `@foreman-ts/core`, but its
declarations need them, so `@foreman-ts/ember` depends on `@foreman-ts/core`.

## Consequences

A host can run an agent in the page with no server. `LocalConnection` still refuses edit,
regenerate, mode and skill commands.
