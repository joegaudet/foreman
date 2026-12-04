# 0104: Unique names in the conformance cases

Status: accepted, 2026-12-04. Wave 7b, integrate. It changes ADR 0123 and ADR 0130.

## Context

Six wave 7 cases named their agent `agent`, and a registry name is unique. A run of all cases
on one server got 409. The Node, Rails and FastAPI tests deleted the agents (and tools) between
the cases.

## Decision

- Each case names its agent after the case (`turn-stop-agent`). The tool names
  (`conformance-ask`, `conformance_echo`) are already unique, and `conformance-ask` is a name of
  the contract.
- A test of `@foreman-ts/conformance` checks that the agent, tool, provider and skill names of
  all cases are unique.
- The one-server tests of Node, Rails and FastAPI do not delete resources between the cases.
  FastAPI still waits for the runs of a case to end.

## Consequences

`pnpm test:live:conformance` runs all cases on one new server. A second run on the same server
gets 409, because the names exist from the first run.
