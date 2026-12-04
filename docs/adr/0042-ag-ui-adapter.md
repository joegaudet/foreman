# 0042: The AG-UI adapter

Status: accepted, 2026-12-04. Milestone M7.

## Context

ADR 0004 asks for remote agents over AG-UI. `@ag-ui/client` 1.0.5 has `HttpAgent`, which posts
a `RunAgentInput` and gives the events as an observable.

## Decision

- `AgUiAgent` uses `agent.run(input)` of an AG-UI agent object (an `HttpAgent` on `url` by
  default), not `runAgent`, so the adapter reads the raw events and does not keep the state of
  the AG-UI agent.
- Each run sends the history as AG-UI messages (image parts are not sent), the Foreman tools
  as AG-UI tools, `threadId` (default: the turn id) and the run id `<turn>-r<n>`.
- A call of a tool that the remote agent runs is a remote call; `TOOL_CALL_RESULT` gives its
  result. A call of a Foreman tool is an AG-UI frontend tool: the adapter runs it here with the
  approval policy, then starts a new run with the results, at most `maxRuns` (8) runs.
- `RUN_FINISHED` gives the usage. `RUN_ERROR` and an HTTP error fail the turn. The signal
  aborts the `AbortController` of the `HttpAgent`.

## Consequences

The recordings follow the documented AG-UI event format; they are not from a live server.
Interrupts (`RUN_FINISHED` with an `interrupt` outcome) end the turn and are not answered.
