# Recordings

Each file is the body of one answer of the Anthropic Messages API (`POST /v1/messages` with
`"stream": true`). The tests give the bytes to the provider through `RecordedFetch`. The files
follow the documented stream format. They are not from a live account, and they hold no key.

| File              | What it shows                                                                        |
| ----------------- | ------------------------------------------------------------------------------------ |
| `text.sse`        | A text answer, a `ping`, and the cache usage.                                        |
| `tool-use.sse`    | A thinking block, text, a tool call in three JSON pieces, a tool call with no input. |
| `overloaded.sse`  | An `error` event (overloaded) after the first text.                                  |
| `max-tokens.sse`  | An answer that stops at the token limit.                                             |
| `rate-limit.json` | The body of a 429 answer.                                                            |
| `thinking.sse`    | An answer to a request with extended thinking: a thinking block, then text.          |
