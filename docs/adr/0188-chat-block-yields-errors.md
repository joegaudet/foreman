# 0188: The block of Chat yields the errors

Status: accepted, 2026-12-04. Wave 7d, `ember2`.

## Decision

The block form of `<Chat>` yields `commandError` (the message of the last refused command) and
`streamError` (the last error of the event stream) with the parts. A host shows them in its own
layout. The default form shows them, as before.
