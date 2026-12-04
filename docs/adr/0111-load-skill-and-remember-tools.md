# 0111: The `load_skill` and `remember` tools

Status: accepted, 2026-12-04. Wave 7, loop.

## Context

ADR 0007 and ADR 0022 define progressive disclosure with a `load_skill` tool, but
`@foreman-ts/skills` had only its definition and a `loadSkill` function, not a tool that an
agent can run. The memory package had a `recall` tool, but the model could not write a note.

## Decision

- **`loadSkillRunner(activations)`** in `@foreman-ts/skills` gives the `load_skill` definition
  with a `run`. It has the shape of a core `Tool`, so `@foreman-ts/skills` needs no
  dependency on `@foreman-ts/core`. A skill that is off or unknown throws, and the router gives
  the error to the model. A function as the argument gives the activations of the session at
  each call (the toggles of ADR 0101 can change between turns).
- **`rememberTool({ store, scope })`** in `@foreman-ts/memory` writes one note. The host sets
  the scope; the model gives only `text`. The schema limits the length (default 1000
  characters). The id is `<turnId>:<toolCallId>`, so the same call writes the same memory one
  time. The metadata has `source: 'remember'` and the turn.

## Consequences

The Node server must add `loadSkillRunner` to the tools of an agent that has a skill index,
and `rememberTool` next to `recallTool` when memory is on.
