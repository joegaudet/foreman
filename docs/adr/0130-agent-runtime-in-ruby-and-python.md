# 0130: The agent runtime in Ruby and Python

Status: accepted, 2026-12-04. Wave 7b (polyglot).

## Context

ADR 0050 and ADR 0052 gave the Rails gem and the FastAPI package no agent loop and no machines:
`run_turn` was a host hook. The 7a contract (ADR 0101) adds cases that need a real turn: stop,
`session-busy`, multi-agent turns, approval resume, budgets, thinking parts and turn times. The
two languages must have the same rules, so that the same conformance cases pass on both.

## Decision

- **Machines.** `Foreman::Harness::Machines` and `foreman_fastapi.machines` have the session,
  turn and tool-call machines of ADR 0003 as tables of transitions (event, from, to, guard).
  `fire(event, *args)` changes the state or raises `InvalidTransition`. The state of a machine
  is the `state` attribute of its resource, so a machine restores from its resource after a
  restart.
- **The runtime.** `Runtime` (Ruby `Foreman::Harness::Runtime`, Python
  `foreman_fastapi.runtime.Runtime`) runs agent turns with the built-in loop. Options:
  `resources`, `bridge`, `provider_for(agent, provider_record)` (gives a provider), `tools`
  (`{ name => callable(arguments) }` for the tools with `execution: server`), `webhooks` (for
  `execution: webhook`), `tracer`, `prices` and `spawn` (runs a block in the background;
  default: a new thread). The API uses the runtime when the host gives no `run_turn` hook.
  `run_turn` stays a hook that replaces the loop.
- **The provider interface.** `provider.chat(request, cancel) { |text| … }` (Ruby) and
  `provider.chat(request, cancel, on_text)` (Python) give
  `{ "parts", "stopReason", "usage" }`. The request has `model`, `system`, `messages` (each
  `{ "role", "parts" }`) and `tools` (`name`, `description`, `inputSchema`). The parts are the
  message parts of the protocol, plus `{ "type": "tool-use", "id", "name", "arguments" }` for a
  tool call of the model. The block gets each text delta. `AnthropicProvider` (Messages API)
  and `OpenAIProvider` (Chat Completions, also for OpenAI-compatible servers and Ollama) speak
  HTTP with server-sent events. A `transport` option replaces the HTTP call, so the tests use
  the recordings of `packages/provider-*/recordings` with no network.
- **Cancel.** Each run has a cancel signal (Ruby `CancelSignal`, Python `threading.Event`). A
  provider checks it between chunks. Stop sets it.
- **A turn.** The API checks, in this order: the session exists; the session is not busy
  (`agentTurn` or `handoff` gives 409 `session-busy`, also for a user turn); the budget of the
  session is not spent (429 `budget-exceeded`, with no `Retry-After`). A user turn is `done` at
  once, with `startedAt` and `endedAt`. An agent turn: the attribute `mode` sets the mode of an
  idle session (`setMode`), the session fires `submit(agents)` (the relationship `agents`, or
  `[authorId]`), and the runtime runs the agents in order in the background. Each next agent
  gets a new turn with the turn before it as `parent`. The session fires `agentDone` after each
  agent.
- **The loop.** `stream` (sets `startedAt`), then up to `max_steps` model calls. Each call
  writes one assistant message (thinking, text and `tool-call` parts), adds the usage and the
  cost to the turn, the session and the budget, and sends `token.delta` events. Each tool call
  of the model gets a `tool-call` resource and the approval policy of its tool: `auto` runs it,
  `deny` denies it, `ask` makes an `approval` resource, fires `requestHuman(approval)`, and
  waits for the answer. The tool results go back to the model as a user message with
  `tool-result` parts. With no tool call, the turn fires `finish` (`done`, `endedAt`). An error
  fires `fail` (`error`). The runtime writes nothing to a turn that is in a final state.
- **Stop.** `POST /foreman/turns/{id}/stop` sets the cancel signal, then fires `cancel` on the
  turn and on each tool call that has not ended, sets `endedAt`, and fires `stop` on the
  session (`idle`). It works also with a `run_turn` hook. A turn that has ended does not change.
- **Approval resume.** An answer of an approval calls `on_answer`, sends the session event
  `tool.resume`, and calls `Runtime#resume`, which wakes the waiting tool call. The tool call
  fires `approve` or `deny(reason)`, and the turn fires `answerHuman`.
- **Budgets.** Before each model call, a spent budget (steps, input tokens, output tokens or
  cost) fails the turn. `timeoutMs` fails a turn that runs longer. `used.steps` counts the
  model calls.
- **The conformance setup.** The Rails and FastAPI conformance tests give a `provider_for`
  that runs the scripts of `config.conformance` (`wait`, `reply`, `ask`) and a `tools` entry
  for `conformance-ask`. The scripts are in the conformance folders, not in the gem or the
  package. The token `conformance` has no limit on registry writes in that setup only.

## Consequences

The Ruby and Python servers run agent turns with no host code. The Ruby loop gives the model
the full history of the session (text, thinking, tool calls and results). The Python loop
gives only the text of the earlier turns (a marked shortcut). In the conformance runs on one
server, the tests delete the agents of a case before the next case, because many cases name
their agent `agent` and a registry name is unique. The Rails test app shares one pinned
SQLite connection between the threads (`pin_connection!`), because each SQLite connection in
memory is a new database. The machine events of a turn go
to the room of its session, as in the Node server. A turn that waits for an approval waits in
its thread; after a restart, the runtime does not resume it (the resources keep the states).
