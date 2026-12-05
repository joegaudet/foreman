# 0103: The loop API in the Node server

Status: accepted, 2026-12-04. Wave 7b, integrate. It changes ADR 0027 and ADR 0123, and adds
to ADR 0111, ADR 0113 and ADR 0125.

## Context

The `loop` agent made `storedMessage`, `modelHistory`, `loadSkillRunner`, `rememberTool`,
`providerEmbedder` and `conformanceAgent`. The Node server still used its own `messageOf`,
`providerHistory` (only the text of earlier turns) and `conformanceTurn`.

## Decision

- **History.** The runtime stores each message of the core with `storedMessage`. It gives the
  model the earlier turns with `modelHistory`, and reads the `tool-call` resources of those
  turns from the store. So a turn after a restart sees the tool calls and their results.
  `messageOf` and `providerHistory` are removed from the server.
- **Skills.** `loopAgents` gives the LoopAgent the `load_skill` tool for the skills of its
  index (the agent, the registry and the `skills` lists of the session). A skill outside the
  index gives an error result. `@foreman-ts/skills` moves from a dev dependency to a dependency
  of the server.
- **Memory.** With the `memory` option, the runtime adds `recallTool` and `rememberTool` to the
  tools of the agent, in the scope of `withMemory`: `{ session, user }`.
- **Embeddings.** The server gets a finished `MemoryStore`, and the store has its embedder. So
  the server does not call `providerEmbedder`: the host makes the store with
  `providerEmbedder` when its provider has `embed`. The README shows it.
- **Conformance.** `conformanceAgents` is an `AgentFactory` that gives `conformanceAgent` of
  `@foreman-ts/core/contract` for `config.conformance`. It replaces `conformanceTurn` and
  `CONFORMANCE_TOOLS`. The conformance run now goes through the `agents` seam, with
  `storedMessage` and the approval hook. The `runTurn` seam and `TurnRun.thinking` stay.

## Consequences

The server has one history path for the core agents, and the scripted conformance agents use
the code of core. A host with a server tool named `recall` or `remember` gets two tools with
one name when memory is on.
