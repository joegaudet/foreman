# 0181: Each guide sample is in a guide test

Status: accepted, 2026-12-04. Wave 7c. It adds to item 3 of the "Quality bar" of the plan.

## Context

The guide tests rendered each page and ran an axe audit. No test ran a code sample of a page,
so a sample could name an API that does not exist.

## Decision

- **The check.** `docs-app/tests/unit/guide-samples-test.ts` reads each page and each guide
  test as text. It fails for a page while a `ts`, `gts` or `js` fence of the page is not in a
  guide test of the page. The rules are in `docs-app/tests/helpers/samples.ts`.
- **The guide tests of a page** `<section>/<page>.md` are the files
  `docs-app/tests/guide/<section>/<page>-test.ts` or `.gts`, and `<page>.node.mts`.
- **"In a test".** Each line of the sample that is not an import is in the test, trimmed, in
  the same order. Other lines can come between them, so the test gives the setup that the
  sample does not show. An import line matches when the test imports each of its names from
  the same module.
- **Where a sample runs.** A `-test.ts` or `-test.gts` file runs in Chrome with the other guide
  tests, with fakes and recordings and no network. Code that cannot run in a browser (the Node
  server, stdio processes, `node:*` modules) goes in a `.node.mts` file. `ember-tsc` type-checks
  it in the `typecheck` step. The test loader of `tests/index.html` does not load `.mts` files,
  so nothing runs it.
- **Values with no component.** `.should` exists only on harness members. `ValueHarness` and
  `TurnRunHarness` (`docs-app/tests/helpers/values.ts`) read a value or an agent turn, so these
  tests use the `should` matchers too.
- **Not checked.** `bash`, `json`, `yaml`, `ruby` and `python` fences.

## Consequences

`docs-app` has dev dependencies on the workspace packages that the samples import. A sample in
a `.node.mts` file is type-checked only. A sample must keep each import on one line.
