# 0041: The agent contract suite and AgentTurn are in core

Status: accepted, 2026-12-04. Milestone M7.

## Context

The plan puts the agent contract suite in `@foreman-ts/test-support` (ADR 0004). But
`@foreman-ts/core` has `@foreman-ts/test-support` as a dev dependency, so test-support cannot
import core, and the suite needs `Agent`, `TurnMachine` and `checkMachineEvent`. Each adapter
of M7 must also give the same events as `LoopAgent` (ADR 0015, ADR 0016): it must drive the
turn machine of the caller and a tool-call machine for each call, give message ids, and end
with `done`. Without a shared helper, each adapter would have a copy of that logic.

## Decision

- **The suite.** `agentContract(options)` is in `@foreman-ts/core/contract`, a subpath of
  core, as `@foreman-ts/skills/contract` (ADR 0023). Each case is a name and an async function
  that throws on a failure, so the suite does not depend on a test runner.
- **The scenarios.** `create(context)` gives an agent on a fake remote side for one scenario:
  `text`, `history`, `tool`, `error`, `cancel`, and `approval` (only for agents that run
  Foreman tools). `CONTRACT` has the values that the fake side gives. The default is all but
  `approval`. An adapter whose protocol has no tool calls (A2A, plain stdio) leaves out `tool`.
- **The checks.** One `done` event, last. Each machine event passes `checkMachineEvent` and
  applies to a new machine in order. The machine events, the result and the turn machine of
  the caller end in the same state. Each tool-call machine event comes after its `tool-call`
  event. The message ids are `<turn>-m<n>` in order, and the text deltas of a message give its
  text. The agent does not throw on a remote error, and stops within the time limit when the
  signal aborts. For `history`, the remote side got the last user message.
- **`ScriptedAgent`.** The reference agent of the suite is in the same subpath. It plays a
  script of steps (text, remote and local tool calls, usage, error, wait).
- **`AgentTurn` and `runAgentTurn`.** Core exports the turn state of an adapter. The methods
  (`text`, `toolCall`, `toolResult`, `runTools`, `approveCall`, `startCall`, `usage`) give the
  events to yield. `runAgentTurn` runs the body of the adapter: `finish` when it returns,
  `fail` when it throws, and `cancel` at once when the signal aborts, also when the body waits.
- **test-support** gets `heldResponse`, `heldStream` and `sseOf` for the fakes of the adapters.

## Consequences

The adapters depend only on core and protocol, and they give the same event order as the
loop agent. A remote call is a tool call with `run` at once; its result sends `succeed` or
`fail`. `@foreman-ts/agent-mcp` does not depend on core, so it cannot use the suite yet (ADR
0047).
