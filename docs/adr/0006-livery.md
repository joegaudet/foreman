# 0006: Livery

Status: accepted, 2026-12-03. Decision 12.

## Decision

A livery is a JSON or YAML file that a JSON Schema in `@foreman-ts/livery` checks. It has:

- tokens: colors, fonts, radius and density, for light and dark, mapped onto Joinery tokens;
- personas: for each agent a name, avatar, accent, greeting, voice and indicator preset;
- launcher: bubble, side panel, full page or inline, with logo and header text.

A livery comes from code, the registry, the skill store or the CLI. The default livery uses the
Workbench tokens and the Foreman gem colors.
