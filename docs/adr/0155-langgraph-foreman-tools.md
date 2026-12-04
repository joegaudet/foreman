# 0155: Foreman tools in a LangGraph graph

Status: accepted, 2026-12-04. Wave 7, adapters.

## Context

A LangGraph graph runs on a remote server, so the adapter cannot give it a function to call.
AG-UI has the same problem, and it uses frontend tools (ADR 0042).

## Decision

- `LangGraphAgent` sends the Foreman tools as `input.tools` (OpenAI function definitions) on
  each run. The graph binds them to its model. When the model calls one of them, the graph
  ends the run and does not run the call.
- The adapter runs each Foreman call of the run with `AgentTurn.runTools()` (the approval
  policy applies), then starts a new run. A stateless run gets the earlier messages, the AI
  message with the calls, and the tool messages. A thread gets only the tool messages. At most
  `maxRuns` (8) runs.
- Each run asks the server for `onDisconnect: 'cancel'`, so a stop of the turn stops the run
  on the server.

## Consequences

The graph must follow the convention (bind `input.tools`, end the run at a call of one of
them). The recordings of the tests follow the documented stream format; they do not come
from a live LangGraph server.
