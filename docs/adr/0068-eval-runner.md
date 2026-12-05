# 0068: The eval runner

Status: accepted, 2026-12-04. Milestone M10. Decision 25.

## Context

Decision 25 asks for an eval runner. The plan does not give its shape.

## Decision

- **A case is one turn.** `EvalCase` has `name`, `input` (a user message, or the full history),
  `checks` and an optional `approve`. The runner runs the cases in order, one turn each, with
  the turn id `eval-<n>`.
- **The target.** `runEvals` takes `agent` (one `Agent`, or a function that gives the agent of
  each case), or `provider` and `model` with a `config` for a `LoopAgent`. So a case can run on
  its own recording with a `ReplayProvider`.
- **The checks.** A check is `{ name, test(run) }`; `test` gives true or a sentence. The built-in
  checks are `textContains`, `textExcludes`, `toolCalled` (with a subset of the arguments),
  `toolNotCalled`, `turnState`, `maxSteps`, `maxInputTokens`, `maxOutputTokens`, `maxCostUsd`
  and `maxDurationMs`. `check(name, test)` makes a custom check.
- **The report.** A case passes when its turn has no error and each check passes. The report has
  each check result, the text, the tool calls, the state, the steps, the usage, the cost and the
  time of each case, and the totals. An agent that throws gives a failed case, and the next case
  runs. `formatReport` gives the report as text.
- **No CLI and no judge.** The runner is a library. A model-graded check (an LLM judge) is a
  custom check that the host writes.

## Consequences

A host runs evals in its own test runner or script. A `foreman eval` command and a judge check
can come later without a change of this shape.
