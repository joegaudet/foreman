# 0174: The version of the CLI and of the workbench plugin

Status: accepted, 2026-12-04. Wave 7b, cli. Adds to ADR 0058.

## Context

`VERSION` of the CLI was a fixed `'0.0.0'`. The workbench plugin (ADR 0058) gives `version`,
and a changeset changes only `package.json`.

## Decision

- `src/version.ts` reads the version from `../package.json`. That path is the same file from
  `src` (the tests) and from `dist` (the build). `--version`, the plugin and the Dovetail
  `hello` use it.
- The plugin keeps contract version 1. `commands()` now also lists `eval` and `whoami`, and
  the summary names the evals.
- The workbench CLI of the site repo (branch `feat/joe/foreman`, `checkPlugin`) accepts the
  built plugin: a check with its `checkPlugin` on `dist/workbench.js` passed.

## Consequences

The site repo needs no change of code for this contract.
