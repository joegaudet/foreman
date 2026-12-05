# 0071: The pgvector memory store

Status: accepted, 2026-12-04. Milestone M10. Decision 26. It adds to ADR 0070.

## Context

The pgvector store must run on `pg`, and the gate must test it with no Postgres server. The
brief said to test it on PGlite with its `vector` extension. PGlite 0.6.1 (the version in the
lockfile) has no `vector` extension in its own package. The extension is in the separate
package `@electric-sql/pglite-pgvector` (0.1.1, peer `@electric-sql/pglite` 0.6.1), which is
not in the lockfile.

## Decision

- **The client** is a structural type `PgQueryable`: `query(sql, params)` that gives
  `{ rows }`. A `pg` Pool, a `pg` Client and PGlite fit it. The package has no runtime
  dependency on a driver.
- **One table** (default `foreman_memories`, a plain SQL name): `id` (primary key), `text`,
  `session_id`, `user_id`, `agent_id`, `metadata` (JSONB), `embedding` (`vector(n)`, with `n`
  from the embedder) and `created_at`. Each scope column has an index. The vector index is
  HNSW with `vector_cosine_ops` (`index: 'none'` leaves it out). The store runs
  `CREATE EXTENSION IF NOT EXISTS vector` unless `extension` is false, and makes the table
  unless `migrate` is false. `memoryTableSql` gives the SQL.
- **A search** orders by `embedding <=> $1::vector` (the cosine distance), then by id, with the
  limit. The score is `1 - distance`. The store applies `minScore` after the limit: the rows
  come in the order of the score, so the result is the same, and the HNSW index can serve the
  `ORDER BY`.
- **An add** is one `INSERT ... ON CONFLICT (id) DO UPDATE`. When one add has the same id two
  times, the last memory wins.
- **The gate test** runs the contract suite on PGlite with a stand-in for the extension, in SQL
  (`packages/memory/tests/pgvector-shim.ts`): a base type `vector` on the text I/O functions,
  with a type modifier, and an operator `<=>` written in SQL. It has no HNSW index, so the test
  uses `extension: false` and `index: 'none'`. The real extension runs only in the opt-in live
  test `packages/memory/tests/live/postgres.live.ts` (`FOREMAN_PG_URL`).

## Consequences

When the coordinator adds `@electric-sql/pglite-pgvector` 0.1.1 to the dev dependencies of
`@foreman-ts/memory`, the gate test can load the real extension
(`PGlite.create({ extensions: { vector } })`) and delete the stand-in.

Wave 7 (loop) did this: the gate test loads `@electric-sql/pglite-pgvector`, runs the contract
suite with the extension and the HNSW index, and the stand-in is deleted.
