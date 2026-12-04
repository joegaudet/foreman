# 0123: The scripted conformance agents of the Node server

Status: accepted, 2026-12-04. Wave 7b, node. Amended by ADR 0103: `conformanceTurn` and
`CONFORMANCE_TOOLS` are not exported any more. The conformance setup uses `conformanceAgents`
(an `AgentFactory`) through the `agents` seam. `TurnRun.thinking` stays.

## Context

The server under test must run an agent with `config.conformance` as a script (ADR 0100):
`wait`, `reply` or `ask`. The `reply` script writes a `thinking` part with a signature. The
`ContentPart` of the provider contract has no thinking part, so a core `Agent` cannot give one.

## Decision

- `conformanceTurn` is a `RunTurn` for the `runTurn` seam, and `CONFORMANCE_TOOLS` has the
  tool `conformance-ask`. Both are exported, so a host can serve the live suite.
- `TurnRun` gets `thinking(text, signature)`. The assistant message of the turn keeps the
  thinking parts before its text part.
- The Node conformance setup gives the token `conformance` a very large registry write bucket.
- The cases use the same names for their agents and tools, and a name is unique in the
  registry. The test that runs all cases on one server deletes the agents and the tools after
  each case.

## Consequences

When core has a thinking part and `ScriptedAgent`, the conformance setup can use the `agents`
seam instead.
