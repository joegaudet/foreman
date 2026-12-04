# 0196: The page parameters in the Node server

Status: accepted, 2026-12-04. Wave 7d, server2. It adds to ADR 0132 and ADR 0194.

## Context

Ruby and Python lists take `page[size]` and `page[after]` (ADR 0132). The Node server did not,
so the conformance case `list-page-size` was pending for `node` (ADR 0194).

## Decision

- A Node list takes `page[size]` (a whole number from 1 to 1000) and `page[after]`. Another
  size gets 400 `bad-request`, with the message `page[size] must be a whole number from 1 to
1000.` and the source `{ "parameter": "page[size]" }`, as in Ruby and Python.
- The page comes from the full filtered list of the store, in the order of the store. It needs
  no change to a record store and no SQL. The rules are the rules of the Python memory store:
  the records after the id `after` (none when no record has that id), at most `size` of them.
- When more records exist, the answer has `links.next`: the path of the list with the query of
  the request, and `page[after]` set to the id of the last record of the page.
- `list-page-size` is not pending for any server.

## Consequences

The three servers pass the same page case. A Node list with pages reads all the records of the
type from the store. A store with a query method can do the page in SQL later.
