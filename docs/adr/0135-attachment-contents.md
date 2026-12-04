# 0135: The bytes of the attachments in Ruby and Python

Status: accepted, 2026-12-04. Wave 7b (polyglot).

## Context

ADR 0101 adds the `attachment` resource and the routes of its content. The resource row holds
JSON, not bytes.

## Decision

- A content store keeps the bytes: `get(id)`, `put(id, bytes)` and `delete(id)`. The default
  is in memory. A host gives a store on its file storage (Rails `config.contents`, FastAPI
  `content_store`).
- `POST /foreman/attachments/{id}/content` takes the body with any media type (the media-type
  check does not apply to the routes below an item). The limit is 10 MiB (422 above it). A
  second upload is 409. The answer sets `size` and `url` (`/foreman/attachments/{id}/content`).
  `GET` gives the bytes with the `mediaType` of the attachment (Ruby) or of the upload
  (Python). A delete of a session deletes its attachments and their bytes.

## Consequences

The default store does not keep the bytes after a restart, and it is for one process.
