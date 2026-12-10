# 0114: ScriptedAgent stays in core, with the conformance modes

Status: accepted, 2026-12-04. Wave 7, loop.

## Context

The wave 7 brief puts `ScriptedAgent` in `packages/test-support/src/agents/`. Wave 4 already
added a `ScriptedAgent` to `@foreman-ts/core/contract` (the reference agent of the agent
contract suite), and the core and memory tests use it. `@foreman-ts/test-support` depends only
on `@foreman-ts/protocol`, and `@foreman-ts/core` has `@foreman-ts/test-support` as a dev
dependency. A move needs a core dependency and a tsconfig reference in test-support (shared
files of the coordinator), and it makes a dependency cycle.

The conformance README asks each server to run an agent with `config.conformance` (`wait`,
`reply` or `ask`) as a script.

## Decision

- `ScriptedAgent` stays in `@foreman-ts/core/contract`. Nothing moves to test-support.
- `conformanceAgent(name, mode)` in the same module gives a `ScriptedAgent` for one turn of a
  mode. `CONFORMANCE_MODES` and `CONFORMANCE_ASK_TOOL` (`conformance-ask`) are exported.
  An unknown mode throws.
- `AgentTurn.start()` moves a turn to `streaming` with no text. The `hang` step of a script now
  calls it first, so `wait` goes to `streaming` before it waits.
- `reply` writes only the text `ok`. The `thinking` part needs a thinking part in the provider
  contract of `@foreman-ts/protocol` first (out of the scope of this agent).

## Consequences

The Node server makes `conformanceAgent(agent.name, agent.config.conformance)` in its agent
factory when the config has `conformance`. If the coordinator wants the agent in test-support,
test-support must depend on core, and core must drop its dev dependency on test-support.
