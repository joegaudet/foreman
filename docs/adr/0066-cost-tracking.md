# 0066: Cost tracking and the price table

Status: accepted, 2026-12-04. Milestone M10. Decision 25.

## Context

Core gives the cost of each request (`costOf`, `ModelPrice`, `usage` events with `costUsd`), but
only when the host gives a `price`. ADR 0010 asks for token and cost totals per turn, session
and agent. The protocol has `usage` and `costUsd` on the turn resource, and no cost field on
the session. A change of the protocol is not in the scope of wave 5.

## Decision

- **The price table.** `MODEL_PRICES` in `@foreman-ts/core` has the list prices of the
  Anthropic first-party API (input, output, cache read, 5-minute cache write, in US dollars for
  one million tokens), as known on 2026-12-04. `priceOf(model, table?)` finds the entry of a
  model id, or of the longest id of the table that is a full part of it
  (`anthropic.claude-opus-5-5`, `claude-sonnet-4-6-20260101`). Other providers have no entry,
  because their prices were not checked; a host gives its own table.
- **The default price.** A `LoopAgent` with no `price` uses `priceOf(model)`. `price: null`
  turns the cost off. An unknown model costs 0, as before.
- **The tracker.** `CostTracker` in `@foreman-ts/server` adds one entry for each usage report:
  session, turn, agent, user (the principal of `POST /foreman/turns`), model, usage and cost. It
  gives the totals of each session, user, agent and turn, and of the server. It stays in memory;
  `onCost` gives each entry to the host. `server.costs` is the tracker; the option `costs` gives
  another one. The delete of a session forgets its session and turn totals.
- **The seam.** In the `runTurn` seam, `addUsage(usage)` with no cost uses the `prices` option of
  the server (default `MODEL_PRICES`) and the `model` of the agent resource.
- **The spans.** Each `chat` span and each `invoke_agent` span has `foreman.cost_usd` (ADR 0065).

## Consequences

The totals of a session and of a user are not resources of the API. A later protocol change
can add a read-only `usage` and `costUsd` to the session resource, or fill `used` of the budget
resource. The prices of the table get old: a change of a list price is a change of the table.
