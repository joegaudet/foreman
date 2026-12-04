# 0183: LocalConnection runs the full chat in the page

Status: accepted, 2026-12-04. Wave 7d, `ember2`. It changes ADR 0143 and the consequences of
ADR 0180.

## Context

`LocalConnection` refused `edit`, `regenerate` and `mode`. It ignored `parent`, `agents` and
`mode`, kept only text parts, made only approvals, and read each answer other than `approve`
as a denial with no reason.

## Decision

- **History.** The connection keeps the parent and the provider messages of each turn. A new
  user turn goes at `parent` of the command. The agent gets the messages of the path to the
  parent of its turn. `edit` makes a new user turn at `parent`. `regenerate` makes a new agent
  turn at `parent`.
- **Agents.** `agentFor(text, agentId)` gives the agent of each agent turn. `text` is the last
  user text of the path. The connection sends `submit` once with the agents, and `agentDone`
  after each one. Each next agent turn has the agent turn before it as parent, as in the Node
  server. A stop sends `stop` and starts no more agents. `settled()` waits for all of them.
- **Mode.** A `mode` command, or a message with a new `mode`, sends `setMode`. Only an idle
  session changes its mode.
- **Parts.** Each `message` agent event becomes a `message` resource through `storedMessage`
  of core: text, thinking, tool-call and tool-result parts. A file of a user message becomes a
  `file` part with the `url` of the attachment. The connection does not upload the bytes.
- **Human steps.** `RunOptions.form` makes an approval of the kind `form`, with the fields as
  `options`. An object answer gives `{ submitted: true, values }`; another answer gives
  `{ submitted: false }`. For an approval, `true`, `approve` and `approved` approve, as in the
  Node server. Another answer denies, with the answer as the reason (or `denied`). After an
  answer, the connection sends the approval again with `state: 'answered'`.
- `@foreman-ts/ember` now imports `storedMessage` from `@foreman-ts/core` at run time, not
  only types.

## Consequences

`LocalConnection` still refuses `skill` and `tool-result`, and it uploads no file.
