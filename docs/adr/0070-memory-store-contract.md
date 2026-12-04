# 0070: The memory store contract

Status: accepted, 2026-12-04. Milestone M10. Decision 26. It adds to ADR 0009 and ADR 0060.

## Context

Decision 26 asks for retrieval memory on pgvector, and on Scribe when it is installed. ADR 0060
puts it in `@foreman-ts/memory`. The plan does not say what a memory is, how a search is
scoped, or how a store gets its vectors.

## Decision

- **A memory** is `{ id, text, scope, metadata, createdAt }`. The scope has three optional
  fields: `session`, `user` and `agent`. The metadata is a JSON object.
- **The store** (`MemoryStore`) works on text: `add(memories)`, `search(query, options)`
  (with `scope`, `limit` and `minScore`), `delete(id)` and `clear(scope)`. A search gives
  `{ memory, score }` hits, the highest score first. A higher score is more similar. The
  default limit is 5. A limit that is not a positive whole number is a `RangeError`. A blank
  text in `add` is a `TypeError`. A blank query gives no hits.
- **The scope of a search** matches a memory when the memory has the same value in each field
  that the scope sets. `clear` needs a scope with at least one field (a `TypeError` otherwise),
  so that a mistake does not delete each memory.
- **An add with the id of an existing memory replaces it.** Then a host can write the same turn
  again with no copies (`rememberMessages` uses the ids `<turnId>:<index>`).
- **The embedder** is injected: `Embedder` has `dimensions` and `embed(texts)`. A store on
  vectors uses it. A store on a search service (Scribe) does not. The package has no model
  provider. `HashEmbedder` hashes the words of a text into a vector with no model and no
  network, for tests and demos.
- **The contract suite** is the public subpath `@foreman-ts/memory/contract`, as
  `@foreman-ts/skills/contract` is for skill stores (ADR 0023). Each store runs it. The cases
  rank texts by their words, so a store on `HashEmbedder` or on a real model passes them.

## Consequences

A host gives the embedder of its provider. The providers of `@foreman-ts/core` have no
embedding API yet; a later wave can add one.
