# 0016: The turn runner, approvals and budgets

Status: accepted, 2026-12-04. Milestone M1.

## Context

ADR 0003 gives the turn and tool-call machines, and ADR 0009 gives the approval policy and
the budgets. The plan does not say in which order the runner sends the events, how argument
rules combine, or when a budget stops a turn.

## Decision

- **Steps.** One step is one request to the model. A turn has steps until a step has no tool
  call (`finish`), a budget stops it, or it fails.
- **Event order.** The first text or tool call sends `stream`. Each tool call of the step
  sends `requestTool(id)`. Then, call by call, the approval policy sends `run`, `deny` or
  `requestApproval`. An `ask` call sends `requestApproval` and `requestHuman('approval')`,
  waits for the `approve` function, then sends `answerHuman` and `approve` or `deny`. All
  approved calls then run at the same time. In the order of the calls, each one sends
  `succeed` or `fail(message)`, then `receiveToolResult(id)`. The last result takes the turn
  back to `streaming` (the eventless transition of ADR 0013).
- **Argument rules.** When rules match, the strictest one wins (deny, then ask, then auto).
  When no rule matches, the default policy of the tool applies. So a rule can make a call
  safer or less safe than the default. A tool with no policy is `auto`.
- **Denials.** The model gets a denial as an error tool result. The reasons of `deny` are
  names: `policy`, `no-approver` (an `ask` call with no `approve` function), or the reason of
  the person (`user` when there is none).
- **Budgets.** The runner checks each budget before each step. A step counts on each budget,
  and each `usage` chunk adds its tokens and cost. A reached limit sends
  `fail('The budget is exceeded: <limit>.')`. The shortest `timeoutMs` of the budgets is the
  time limit of the turn; at the limit, the runner aborts the request and sends
  `fail('The turn timed out.')`.
- **Cancel.** The signal of the caller sends `cancel` to each open tool call and to the turn.
- **Retry.** When a step fails with a retry hint (ADR 0015) before its first text or tool
  call, the runner waits and sends the request again, at most `maxRetries` times (default 2).
  The wait is the larger of the hint and `baseDelayMs * 2^(attempt - 1)`, at most
  `maxDelayMs` (defaults 1 s and 30 s).

## Consequences

A client that applies the machine events gets the same states as the server. The server
gives the `approve` function: it sends the approval to a person and waits for the answer.
