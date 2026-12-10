# 0173: `foreman eval`

Status: accepted, 2026-12-04. Wave 7b, cli.

## Context

ADR 0116 gives `runEval(config)` with checks as data, for a `foreman eval` command. A config
has provider or agent objects, so it cannot be JSON or YAML.

## Decision

- `foreman eval <module>` loads a JavaScript module. Its default export is the `EvalConfig`
  of `runEval`, or a function that gives it (also async). `Context.loadModule` is the one
  loader of `dev --module` and `eval`.
- The CLI checks the shape: `cases` is an array, and the config has `agent`, or `provider`
  and a string `model`. `runEval` checks each case and each check spec.
- The command writes `formatReport(report)`. The exit code is 1 when a check fails.
- New dependency: `@foreman-ts/evals` (workspace).

## Consequences

An eval runs in CI with `foreman eval evals.mjs`. A JSON report flag is not in this version.
