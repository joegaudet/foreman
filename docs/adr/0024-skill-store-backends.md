# 0024: The skill store backends

Status: accepted, 2026-12-04. Milestone M2. It adds to ADR 0007 and ADR 0023.

## Decision

- **`store-fs`, the folder store.** Each skill is the folder `<dir>/<name>/` in the Agent
  Skills format. The name in `SKILL.md` must be the folder name. A `put` writes a new folder
  next to the old one and then renames it, so files that the skill does not have go. The store
  does not follow symbolic links. The files are UTF-8 text.
- **`store-fs`, the git store.** The same files in a git repository, through the `git` CLI
  (no library). Each change is one commit with only the folder of that skill, with the message
  `Add skill <name>`, `Update skill <name>` or `Delete skill <name>`. The versions of a skill
  are the commits that changed its folder (`git log --no-renames`), without the commits that
  delete `SKILL.md`. `get` with a version reads the files of that commit. One command runs at a
  time.
- **`store-sql`.** One store for SQLite and Postgres, on a small `SqlClient` interface
  (`dialect`, `query`, `transaction`) with `?` placeholders. The adapters for better-sqlite3,
  PGlite and `pg` use structural types, so the package has no runtime dependency on a driver.
  Two tables: `<prefix>skill_versions` (each version as canonical JSON text) and
  `<prefix>skills` (the current version). The columns are `TEXT` and `INTEGER`, so the same
  SQL runs on both. The prefix must be a plain SQL name. The store makes the tables unless
  `migrate` is false; `skillTablesSql` gives the SQL. The gate tests SQLite and PGlite, and the
  `pg` adapter on a fake pool over PGlite. A real Postgres server runs only in the opt-in
  script `test:live:postgres` of the package, with `FOREMAN_PG_URL`.
- **`store-http`, the registry store.** A client of the `skill` resources of the HTTP API,
  with an injected `fetch`. The resource holds `name`, `description`, `body`, `tools`,
  `triggers` and `pinned`; `put` reports the other fields in `lost`. The livery relationship
  needs a livery id, not a name, so the store does not set it. The store finds a skill by name
  in the list (the API has no filter yet). The API has no versions of a skill, so the store
  has no `versions`.
- **`store-http/npm`, the npm store.** A package gives skills with `foreman.skills` in its
  `package.json` (a folder or a list of folders of skill folders). The store reads the
  installed dependencies of the project. It is read-only. Two packages with the same skill
  name are an error. It is a separate subpath because it needs Node.
- **`store-browser`.** IndexedDB through `idb`, with the object stores `versions` and
  `current`, and an in-memory store. Both keep versions.

## Consequences

- The registry server can give a `filter[name]` parameter and a list of versions of a skill.
  Then the HTTP store can use them.
- A binary file in a skill folder needs a change to the model (ADR 0020).
