# 0145: YAML liveries, and no Ajv in the browser

Status: accepted, 2026-12-04. Wave 7b, `ember`. It changes ADR 0040.

## Context

ADR 0040 read JSON only and used a small schema check. Wave 7 adds `yaml` and `ajv` to
`@foreman-ts/livery`. `<Livery>` calls `toLivery` in the browser. Ajv compiles each schema to
code with `new Function`, and a strict Content Security Policy (no `unsafe-eval`) refuses it.
Wave 7 also makes Foreman work under a strict CSP (ADR 0146).

## Decision

- `parseLivery(text)` reads YAML or JSON text with `parse` of `yaml` (JSON is YAML 1.2). Text
  that does not parse gives one issue at `''`: `is not valid YAML or JSON: …`.
- The check stays the small check of ADR 0040, with no code generation.
- A unit test checks that Ajv (`Ajv2020`, with `uri-reference`) gives the same answer as the
  small check for the default livery, the example liveries and bad liveries. So `ajv` is a dev
  dependency of `@foreman-ts/livery`, not a dependency.

## Consequences

A YAML livery works in the browser under a strict CSP. A new keyword in the livery schema still
fails the keyword test, and the Ajv test shows a difference.
