# 0013: The contracts are in @foreman-ts/protocol

Status: accepted, 2026-12-03. Milestone M0.

## Context

M0 must make the contracts before the packages that implement them: the machines, the skill
and livery JSON Schemas, and `FakeProvider` before `@foreman-ts/core` has the `Provider`
interface. Ruby and Python must read the same contracts.

## Decision

- **The machine contract.** `@foreman-ts/protocol` lists the states of each machine, its events
  and the type of each argument of each event (`MACHINES`, `checkMachineEvent`).
  `@foreman-ts/machines` implements the machines, and its tests check each machine against the
  lists. `parseEvent` checks the name and the arguments of each machine event before a client
  applies it. So the protocol does not depend on Switchyard.
- **The events of the machines.** The plan gives the states (ADR 0003). M0 chose the events:
  - session: `claim`, `release`, `submit(agents)`, `handOff(agent)`, `acceptHandoff`,
    `agentDone`, `stop`, `pause`, `resume`, `setMode(mode)`, `close`. `submit` gets the agents
    that answer, in order; `agentDone` gives the turn to the next one, or the session goes
    idle. Only the moderator and handoff modes allow `handOff`. `stop` is a member of the
    Switchyard `Machine`, so the method is `stopAgents` with `event: 'stop'`.
  - turn: `stream`, `requestTool(id)`, `receiveToolResult(id)`, `requestHuman(kind)`,
    `answerHuman`, `finish`, `fail(message)`, `cancel`. An eventless transition goes from
    `awaitingTool` to `streaming` when no tool call waits.
  - tool call: `requestApproval`, `approve`, `deny(reason?)`, `run`, `succeed`,
    `fail(message)`, `cancel`. The approval policy chooses `run`, `requestApproval` or `deny`.
- **The provider stream contract.** `ProviderRequest` and `ProviderChunk` are in the protocol
  package. `FakeProvider` (M0) and the recorded streams use them. `@foreman-ts/core` (M1)
  defines the `Provider` interface on them.
- **The JSON Schemas.** The skill and livery JSON Schemas are in the protocol package, as
  TypeScript values (`skillSchema`, `liverySchema`). `@foreman-ts/skills` and
  `@foreman-ts/livery` re-export them. `packages/protocol/json/` has JSON copies of the
  schemas and of the OpenAPI document, for Ruby and Python. A unit test fails when a copy is
  not current.
- **The resources.** One definition for each resource (`RESOURCES`) gives the JSON Schema of
  each attribute, the OpenAPI document and the TypeScript types. A `satisfies` check makes the
  definition and the attribute interface have the same fields.

## Consequences

A change to a machine, an event or a resource starts in `@foreman-ts/protocol`. The machine
tests, the OpenAPI copy and the conformance suite then show what else must change.
