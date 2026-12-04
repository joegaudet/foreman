# 0156: AG-UI interrupts are human steps

Status: accepted, 2026-12-04. Wave 7, adapters.

## Context

ADR 0042: a `RUN_FINISHED` with an `interrupt` outcome ended the turn, and nobody answered
the interrupt. AG-UI 1.0 resumes a run with a new run that has `resume` entries
(`interruptId`, `status`, `payload`).

## Decision

- A call of a tool that the remote agent runs is now a deferred call: `TOOL_CALL_RESULT` (or
  the approval) runs it. So an interrupt can ask for its approval first.
- An interrupt with the `toolCallId` of a call of the turn is an approval:
  `AgentTurn.approveCall` asks the person with the `approve` function of the run. The resume
  entry is `{ status: 'resolved', payload: { approved: true } }`, or
  `{ approved: false, reason }` for a denial.
- Each other interrupt goes to the `interrupt` function of the config, which gives the status
  and the payload. Without it, the turn ends as before.
- The next run sends the answers in `resume`, in the same turn. It counts in `maxRuns`.
- The stop of the turn calls `abortRun()` of the AG-UI agent (any `AbstractAgent`, not only an
  `HttpAgent`).

## Consequences

Core has no form step for adapters, so a form interrupt is not a Foreman form step yet. The
`interrupt` function is the hook until core has one (`RunOptions` and `AgentTurn` need a
`form` human step).
