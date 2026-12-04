# 0030: The machines of the chat UI

Status: accepted, 2026-12-04. Milestone M4.

## Context

The quality bar says that state goes through Switchyard machines. The session, turn and
tool-call machines of `@foreman-ts/machines` hold the state of the server (ADR 0003). The chat
also has state that only the client has: the offline queue, the answer of a human step while
it goes to the server, and the mode of the composer (new message or edit).

## Decision

- `@foreman-ts/ember` has three small Switchyard machines in `src/chat/machines.ts`:
  - `OutboxMachine`: `online`, `offline`. `enqueue` keeps a message while offline; `drain`
    empties the queue after `connect`.
  - `ApprovalMachine`: `open`, `sending`, `answered`, `failed`. `confirm` also comes from the
    store feed, when another person answers first.
  - `ComposerMachine`: `compose`, `editing` (with the id of the edited turn).
- These machines are not in `@foreman-ts/machines`, because the server never sends their
  events and other clients do not share them.
- The machines do not track their context fields (ADR 0003, open item of wave 3). Each getter
  that reads a context field (for example `holder` or `humanKind`) reads `machine.state`
  first. Each Switchyard transition, also a transition with no target, makes the state
  "dirty", so Ember renders the new context.
- The `data-state` of a component comes from a machine: the composer gives `editing`,
  `locked` (the session machine is in `agentTurn` or `handoff`), `offline` or `ready`.

## Consequences

A component keeps no status flag of its own. Form values (the draft, the attachments, the
values of a form step) are data, not state, and stay in tracked fields.
