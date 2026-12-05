# 0158: The form human step for agents

Status: accepted, 2026-12-04. Wave 7, adapters.

## Context

The turn machine has the human kinds approval, form and choice (ADR 0003), but core had only
the approval: `RunOptions.approve` and `AgentTurn.approveCall`. An AG-UI interrupt and an MCP
elicitation can ask for a form, and the adapters had only their own hooks (ADR 0151, ADR 0156).

## Decision

- `RunOptions.form` is a `FormFiller`: `(request, signal) => Promise<FormAnswer>`.
  `FormRequest` has `turnId`, `id`, `prompt`, `fields` (the property names of the schema) and
  `schema`. `FormAnswer` is `{ submitted: true, values }` or `{ submitted: false }`.
- `AgentTurn.askForm(id, prompt, schema)` sends `requestHuman('form')`, gives a `form` agent
  event with the request, waits for the `form` function, and sends `answerHuman`. It uses the
  existing machine events, and the machines do not change. The arguments of these machine
  events cannot hold field names or values, so the `form` event and the `FormAnswer` hold
  them.
- Without a `form` function, `askForm` gives `{ submitted: false }` and sends no event. A stop
  while a form waits cancels the turn at once.
- `AgUiAgent`: an interrupt that is not an approval goes to `config.interrupt` when it is
  given (an override), else to `askForm`. A submitted form resumes with the values as the
  payload; a form with no values resumes with `status: 'cancelled'`. With neither function,
  the turn ends, as before.
- `McpAgent`: a form elicitation goes to `config.elicit` when it is given (an override), else
  to `askForm`. A submitted form answers `accept` with the values (strings, numbers, booleans
  and string lists); else `decline`. A URL elicitation is declined.

## Consequences

The Node server must handle the `form` agent event: make an `approval` resource of the kind
`form` with the prompt and the fields, and give the answer of the person to the `form`
function. `LoopAgent` does not ask for forms.
