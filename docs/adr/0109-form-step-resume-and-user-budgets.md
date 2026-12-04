# 0109: The form step in the Node server, the resume after a restart, and user budgets

Status: accepted, 2026-12-04. Wave 7b, polish. It adds to ADR 0124, ADR 0130, ADR 0131 and
ADR 0158.

## Context

Four open items of wave 7b:

- ADR 0158 gives core the form human step, but the Node server did not handle the `form`
  agent event.
- ADR 0130 left a shortcut in Ruby and Python: after a restart, the answer of an approval did
  not resume the tool call. The Node server does it (ADR 0124).
- A `budget` has the scope `user`, but the protocol has no link from a budget to a user.
- The Ruby and Python `Hooks` listed the hook records for each session event, also for each
  `token.delta`.

## Decision

- **The form step in Node.** The runtime gives a `form` function to each core `Agent`. A form
  request makes an `approval` of the kind `form`, with the prompt and the field names as
  `options`, and no `toolCall`. A PATCH with a JSON object as `answer` gives
  `{ submitted: true, values }` to the agent. Any other answer gives `{ submitted: false }`. A
  stop of the turn rejects the wait. Only the process that runs the turn resumes a form,
  because `tool.resume` has no field for the values (a `shortcut:` comment marks it). When no
  run of the process waits for the form (after a restart), the turn fails with the restart
  message of ADR 0124, and the session goes idle.
- **The resume after a restart in Ruby and Python.** When no run of the process waits for an
  approval, `Runtime#resume` (Ruby) and `Runtime.resume` (Python) do what ADR 0124 does in
  Node: the turn fires `answerHuman`, the tool call runs (or is denied), its result goes to a
  `tool` message, so that the next turn gives the model the call and the result. Then the turn
  fails with `The server restarted during the turn. Start a new turn to go on.`, and the
  session goes idle. A `run_turn` hook does not get this: the host gets the answer through
  `on_answer`. Ruby `Runtime#shutdown` also wakes each wait for an approval.
- **User budgets: not done.** A user budget needs a link from a budget, or from a principal,
  to a user. The protocol does not have it, `packages/protocol` is outside this scope, and
  the Node server has no user budgets. A host hook only in Ruby and Python would make the
  three servers different. Until the protocol has the link, a host links the same budget with
  the scope `user` to each session of the user: `used` then counts the turns of all these
  sessions, and the check refuses the next turn in each of them.
- **The hook cache.** The Ruby and Python `Hooks` keep the list of hook records, and clear it
  at each change of a hook in the resource service (`on_change`). The cache is per process
  (a `shortcut:` comment marks it).

## Consequences

An AG-UI interrupt or an MCP form elicitation shows as an approval of the kind `form`, and the
answer of the client resumes the agent. A restart of a Ruby or Python server keeps the result
of an approved tool call. With more than one process and no shared runs, the process that
gets the answer ends the turn, also when another process still waits for it. User budgets
need a protocol decision first.
