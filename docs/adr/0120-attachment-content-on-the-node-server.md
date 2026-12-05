# 0120: The content of an attachment on the Node server

Status: accepted, 2026-12-04. Wave 7b, node.

## Context

ADR 0101 adds the `attachment` resource and two routes for its bytes. The registry keeps the
resources, but a record store is not a good place for the bytes of a file.

## Decision

- An `AttachmentStore` (`get`, `put`, `delete`) keeps the bytes. `MemoryAttachmentStore` is the
  default. The host gives another store with the option `attachments`.
- The option `maxAttachmentBytes` is the limit of one file. The default is 10 MiB. A larger
  upload gets 422 (`invalid`, pointer `/data`). The body limit of Hono stops the read at the
  limit, also for a body with no `Content-Length`. Then the server checks the length again.
- The server keeps the bytes as they come. It does not parse them. The `GET` route gives them
  with the `mediaType` of the attachment. `url` is the path of the content route.
- The stop route and the content routes take no JSON:API body, so the media type check does
  not apply to them. The resource routes still get 415 for another media type.
- The routes call `authorize` with the existing actions: a stop and an upload are `update`,
  and a read of the content is `read`. No new action is necessary for the Benchdog adapter.
- A delete of an attachment or of its session deletes the bytes too.

## Consequences

A host with more than one process must give a shared attachment store. A file up to the limit
goes into memory before the store gets it. A host that needs large files must give a store and
a route that stream.
