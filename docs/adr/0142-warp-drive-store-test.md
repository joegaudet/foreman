# 0142: The render test with a real WarpDrive store

Status: accepted, 2026-12-04. Wave 7b, `ember`. It closes the open item of ADR 0034.

## Context

ADR 0034 gives `foremanSchemas(withDefaults)`, but no test ran a real store, because
`test-app` had no WarpDrive build config.

## Decision

- `test-app/ember-cli-build.mjs` calls `setConfig(app, import.meta.dirname, { compatWith:
'5.9', deprecations: {} })` of `@warp-drive/core/build-config` between `new EmberApp` and
  `compatBuild`. `test-app` has the dev dependency `@warp-drive/ember` ^5.9.1, and the test
  imports `@warp-drive/ember/install` for the signal hooks. The app code does not import it.
- `tests/chat/warp-drive-test.gts` makes a store with `useRecommendedStore`, the JSON:API
  cache and `foremanSchemas(withDefaults)`. A request handler gives the history. The test reads
  each resource from the cache (`store.cache.peek`), loads it into the session, and checks the
  thread with `ThreadHarness`.

## Consequences

The schemas use links mode (`async: false`). WarpDrive then needs a `links.related` on each
relationship, or the related resource in `included`. The Foreman servers give only `data`, so
a host that puts their documents in a WarpDrive store gets an error in development builds. The
test fixture has links. The servers should add `links.related` (a protocol change for a later
wave).
