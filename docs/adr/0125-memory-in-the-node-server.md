# 0125: Memory in the Node server

Status: accepted, 2026-12-04. Wave 7b, node. It adds to ADR 0072.

## Context

ADR 0072 left memory out of the server: a host had to wrap its agents with `withMemory` in
its own `agents` factory. Wave 7 asks for memory by default when the host gives a store.

## Decision

- The server option `memory` is a `MemoryStore` of `@foreman-ts/memory`. With it, the runtime
  wraps each core `Agent` of the `agents` factory with `withMemory`.
- The scope is the one of ADR 0072: `{ session, user }`, with the principal that started the
  turn as `user`. A turn with no principal has the scope `{ session }`.
- An agent with `config.memory: false` has no memory.
- The `runTurn` seam does not get memory: it has no core `Agent` to wrap.
- `@foreman-ts/memory` is a new workspace dependency of `@foreman-ts/server`.

## Consequences

A host with a store gets recall and writes with no more code. A host that wants another scope
(for example the user only, across sessions) gives no `memory` option and wraps its agents
itself, as before.
