# @foreman-ts/store-sql

A Foreman skill store on SQL, with versions (ADR 0007, ADR 0024). One store runs on SQLite
(`better-sqlite3`), on PGlite and on Postgres (`pg`). It passes the store contract suite of
`@foreman-ts/skills/contract`.

```ts
import Database from 'better-sqlite3'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'
import { pgClient, pgliteClient, sqlSkillStore, sqliteClient } from '@foreman-ts/store-sql'

const sqlite = await sqlSkillStore({ client: sqliteClient(new Database('skills.db')) })
const pglite = await sqlSkillStore({ client: pgliteClient(await PGlite.create()) })
const postgres = await sqlSkillStore({ client: pgClient(new pg.Pool({ connectionString })) })

await postgres.put({ name: 'house-style', description: 'Our style.', body: '...' })
await postgres.versions('house-style') // [{ version: 1, updatedAt }]
await postgres.get('house-style', { version: 1 })
```

## The tables

| Table                    | Columns                                        | What it holds                     |
| ------------------------ | ---------------------------------------------- | --------------------------------- |
| `<prefix>skill_versions` | `name`, `version`, `document`, `updated_at`    | Each version of each skill (JSON) |
| `<prefix>skills`         | `name`, `description`, `version`, `updated_at` | The current version of each skill |

The default prefix is `foreman_`. The store makes the tables when they do not exist. With
`migrate: false` it does not; `skillTablesSql(dialect, prefix)` gives the SQL for a migration
tool. A delete removes the row of `<prefix>skills` and keeps the versions. A `put` with the
same content makes no new version.

## The adapters

`SqlClient` has `dialect`, `query(sql, params)` and `transaction(action)`. The SQL uses `?`
placeholders; the Postgres adapters change them to `$1`, `$2`. The adapters use structural
types, so this package does not depend on the drivers. Give your own driver.

- `sqliteClient(db)`: better-sqlite3 is synchronous, so the adapter runs one operation at a
  time. A transaction is `BEGIN IMMEDIATE` ... `COMMIT`.
- `pgliteClient(db)`: uses the transactions of PGlite.
- `pgClient(pool)`: a transaction takes one connection of the pool and releases it at the end.

## Tests

The gate runs the store on SQLite (in memory and in a file) and on PGlite, and the `pg`
adapter on a fake pool over PGlite. The live test runs the store on a real Postgres server.
The gate does not run it:

```bash
FOREMAN_PG_URL=postgres://postgres@localhost:5432/postgres pnpm --filter @foreman-ts/store-sql test:live:postgres
```
