# 0034: The WarpDrive schemas of the chat resources

Status: accepted, 2026-12-04. Milestone M4.

## Context

Decision 23 says that sessions, turns and messages are JSON:API resources in WarpDrive. A
WarpDrive module needs the WarpDrive build config (`setConfig` in `ember-cli-build`) and the
signal hooks (`@warp-drive/ember`). `test-app` has neither, and its config is a shared file.

## Decision

- `foremanSchemas(withDefaults)` gives the schemas of `session`, `turn`, `message`,
  `tool-call` and `approval`. The host gives `withDefaults` of `@warp-drive/core/reactive`, so
  `@foreman-ts/ember` imports no WarpDrive module, and an app with no WarpDrive config can use
  the chat.
- The fields come from `RESOURCES` of `@foreman-ts/protocol`: one `field` for each attribute,
  and a sync `belongsTo` or `hasMany` in links mode (`async: false`, `inverse: null`) for each
  relationship to another chat resource. A relationship to another type (for example the
  `agents` of a session) stays out.
- The Dovetail feed puts the resources in the store (ADR 0033). `ChatSession.load(document)`
  reads a JSON:API document, for example the history that a request of the store gave.

## Consequences

A unit test checks the fields. No test runs a real store yet: `test-app` needs the WarpDrive
build config and the signal hooks first (a coordinator change).
