# 0051: One resource table for ActiveRecord and SQLAlchemy

Status: accepted, 2026-12-04. Milestone M8.

## Context

The Node server keeps the resources in a `RecordStore` (memory by default). The Rails engine
must use ActiveRecord, and the FastAPI package must use SQLAlchemy. The protocol has 14
resource types, and the checks of the attributes are in the schemas (ADR 0054), not in the
database.

## Decision

- **One table.** Both servers use the table `foreman_records`: an integer key,
  `resource_type`, `resource_id`, `payload` (text: the attributes and the relationships as
  JSON), `created_at` and `updated_at`, and a unique index on the type and the id.
- **The same store interface.** The store has `list(type)`, `get(type, id)`, `put(record)` and
  `delete(type, id)`, as the `RecordStore` of `@foreman-ts/registry`. The memory store, the
  ActiveRecord store and the SQLAlchemy store use it. The resource service does the filters
  of a list in code.
- **The migration.** The engine has the migration `CreateForemanRecords` and adds its
  `db/migrate` path to the app. The FastAPI package has `SqlStore.create_tables()`, and a host
  with Alembic can make the same table.

## Consequences

The servers need no migration when a resource gets a new attribute. A list reads each row of
the type, so a large registry needs SQL filters and pages later. A host can query the JSON in
the database, but the columns are not typed.
