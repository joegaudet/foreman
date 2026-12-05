# 0043: The A2A adapter

Status: accepted, 2026-12-04. Milestone M7.

## Context

ADR 0004 asks for remote agents over A2A. `@a2a-js/sdk` 1.3.0 speaks A2A 1.0: proto-shaped
types, the transports JSON-RPC and HTTP+JSON, and a v0.3 compatibility layer.

## Decision

- `A2AAgent` reads the agent card at `url` on the first turn and makes a client with
  `ClientFactory` (JSON-RPC and HTTP+JSON transports, an injected `fetch`). `client` takes a
  client that the host made.
- Each turn sends the last user message with `SendStreamingMessage`. A2A keeps the conversation
  of a context id, so `contextId` (default: the turn id) selects it.
- The answer is the text of artifact updates and of direct messages. Status messages of a
  working task are progress. The status message of `completed`, `input-required` or
  `auth-required` is the answer when no artifact gave text. `failed`, `rejected` and
  `canceled` fail the turn. The signal aborts the stream and sends `CancelTask`.
- A2A has no tool calls, so the contract suite runs `text`, `history`, `error` and `cancel`.

## Consequences

The real client of the SDK reads the recordings, so a change of the wire format shows in the
tests. The recordings are written from the documented JSON-RPC format, not from a live agent.
An `input-required` task ends the turn; the next turn does not continue the same task.
