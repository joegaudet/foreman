# 0040: The livery file, its check, and the default livery

Status: accepted, 2026-12-04. Milestone M6.

## Context

ADR 0006 says that a livery is a JSON or YAML file that the JSON Schema checks. The schema is
in `@foreman-ts/protocol` (ADR 0013). `@foreman-ts/livery` depends only on
`@foreman-ts/protocol`: it has no `yaml` and no `ajv`. The Foreman gem does not exist yet
(wave 6).

## Decision

- **JSON now.** `parseLivery(text)` reads JSON text. `validateLivery(value)` checks a value.
  `toLivery(input)` does both and throws `InvalidLiveryError`. Each issue has a JSON pointer
  and a message. YAML is not read yet. To read it, the package needs `yaml` (the version that
  `@foreman-ts/skills` uses).
- **A small schema check.** The check walks `liverySchema` with the keywords that it uses:
  `type`, `required`, `properties`, `additionalProperties`, `items`, `enum`, `minLength` and
  `format` (`uri-reference`: no white space). A unit test fails when the schema uses another
  keyword. With `ajv`, the package can use the same check as the registry.
- **Extra rules.** Two personas must not have the same agent. CSS values must be safe
  (ADR 0039).
- **The default livery.** `defaultLivery` (name `foreman`, a bubble launcher) uses the
  Workbench tokens of `ember-workbench/site.css`: the background, ink, muted text and line
  colors for light and dark, and the Inter and JetBrains Mono fonts. The Foreman colors are
  the stone of the clipboard (`#44403c` light, `#e7e5e4` dark) as the primary color, and the
  amber of the gem check marks as the accent (`#d97706` light ring and persona accent,
  `#fbbf24` dark ring, soft amber for `accent`). `FOREMAN_COLORS` holds them. When wave 6
  makes the gem, its colors go there.
- **Examples.** `exampleLiveries` has one livery for each launcher mode: `harbor` (bubble),
  `greenhouse` (side panel), `night-shift` (full page) and `paper` (inline). The stories and
  the demo use them.

## Consequences

The CLI and the registry can check a livery with this package. A YAML livery fails until the
package gets `yaml`.
