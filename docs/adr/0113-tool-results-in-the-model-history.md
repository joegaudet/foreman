# 0113: Tool results in the model history

Status: accepted, 2026-12-04. Wave 7, loop.

## Context

ADR 0027 kept only the text of the user and assistant messages in the history of a model. So
in a later turn the model did not see its tool calls or their results. Wave 7a added the
`tool-result` message part (ADR 0101). A stored `tool-call` part has only the id of its
`tool-call` resource; the name and the arguments are in that resource.

## Decision

- `modelHistory(messages, toolCall)` in `@foreman-ts/core` gives the provider messages of a
  stored history. `toolCall(id)` gives the name and the arguments of a stored call. The text,
  the tool calls and the tool results go to the model. System messages and the `ui`, `file`
  and `thinking` parts do not.
- A call stays only when its result is in the `tool` messages just after its assistant
  message, and a result stays only after its call. The Anthropic and OpenAI APIs refuse an
  unpaired call or result (for example after a cancelled turn).
- A result with an `error` goes to the model as an error result with the error text. A result
  that is not a string goes as JSON.
- `storedMessage(message, toolCallId)` is the other direction: a message of tool results
  becomes a `tool` message of `tool-result` parts (before, they were `text` parts).

## Consequences

The Node server must use `storedMessage` in place of its `messageOf`, and `modelHistory` in
place of `providerHistory`, with a lookup of the `tool-call` resources of the session.
Thinking parts stay out of the history until the provider contract has a thinking part (see
`docs/wave7/loop.md`).
