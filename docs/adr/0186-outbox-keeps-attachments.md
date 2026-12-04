# 0186: The offline outbox keeps the attachments

Status: accepted, 2026-12-04. Wave 7d, `ember2`.

## Decision

A `QueuedMessage` has `attachments`. When the connection opens again, the session sends each
queued message with its attachments, so the connection uploads the files then (ADR 0140). The
files stay in the memory of the page; a new page loses the queue, as before.
