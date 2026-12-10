# 0105: The full history in the Python loop

Status: accepted, 2026-12-04. Wave 7b, integrate. It changes ADR 0130.

## Context

ADR 0130 left a shortcut: the Python loop gave the model only the text of earlier turns. The
Ruby loop gives the full history.

## Decision

- The Python loop gives the model the text, the signed thinking, and each tool call (a
  `tool-use` part with the id, name and arguments of the `tool-call` resource) with its result.
  A `tool` message becomes a `user` message, as in Ruby.
- The pairing rule of `modelHistory` (ADR 0113) applies: a call with no result (a stopped
  turn) and a result with no call are left out, because the model APIs refuse them. A thinking
  part with no signature, and an assistant message with only thinking, are left out.

## Consequences

The Python loop sends the same history as the Node server. The Ruby loop does not use the
pairing rule yet: a stopped turn with a call that has no result can make the next Anthropic
request fail there.
