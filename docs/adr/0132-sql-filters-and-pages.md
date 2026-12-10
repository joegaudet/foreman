# 0132: SQL filters and pages for lists

Status: accepted, 2026-12-04. Wave 7b (polyglot). Amended by ADR 0196: the Node server has
the page parameters too.

## Context

ADR 0051 keeps each resource as one JSON row, and the resource service filtered the lists in
code. A large registry or a long session needs the filter in SQL and pages. The protocol has
no page parameters yet.

## Decision

- **A links table.** `foreman_links` has `resource_type`, `resource_id`, `name` and
  `target_id`: one row for each related id. The store writes the rows with the record and
  deletes them with it. The Rails engine has the migration `CreateForemanLinks`; the FastAPI
  `SqlStore.create_tables()` makes the table.
- **`query`.** A store can have `query(type, filter, after, limit)`, which gives the records and
  the cursor of the next page. The filter is a subquery on the links table. The order is the
  integer key of the row. The cursor is the id of the last record of the page. The memory
  stores have the same method in code. A store with no `query` still works.
- **The API.** A list takes `page[size]` (1 to 1000; else 400 with the source `parameter`) and
  `page[after]`. When more records exist, the answer has `links.next`, with the filters and the
  page parameters. A list with no page parameters has each resource, as before, so the
  conformance cases do not change.

## Consequences

The Node server does not have these parameters yet. A later protocol change can add them to
the OpenAPI document and to a conformance case.
