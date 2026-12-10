# 0121: The budget checks of the Node server

Status: accepted, 2026-12-04. Wave 7b, node.

## Context

The `budget` resource has limits and a read-only `used` field, but the Node server did not
use them. ADR 0101 adds the error `budget-exceeded` (429), with `Retry-After` only when the
budget has a reset time.

## Decision

- Before the server makes an agent turn, it reads the budget of the session. When `used` has
  got to a limit (`maxInputTokens`, `maxOutputTokens`, `maxCostUsd` or `maxSteps`), the answer
  is 429 `budget-exceeded`, and the server makes no turn.
- Each model request of a turn adds its tokens and its cost to `used`, and adds 1 to
  `used.steps`. A step is one model request, as in the budgets of core.
- The protocol has no reset time for a budget. So the answer never has `Retry-After`. The
  server does not add a field to the protocol for it.
- A user turn does not use the budget, and the server does not refuse it.

## Consequences

A budget stops the next turn, not the turn that runs. The core budgets of a `LoopAgent` stop a
run in the middle. A reset time needs a change to the protocol first.
