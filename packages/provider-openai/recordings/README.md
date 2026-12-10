# Recordings

Each file is the body of one answer of an OpenAI-compatible chat completions endpoint
(`POST /chat/completions` with `"stream": true`). The tests give the bytes to the provider
through `RecordedFetch`. The files follow the documented stream format and the output of open
models that the provider repairs. They are not from a live account, and they hold no key.

| File                   | What it shows                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `text.sse`             | A text answer with an OpenRouter comment, then the usage with cached tokens.                               |
| `tool-calls.sse`       | Two tool calls; the arguments of the first come in pieces.                                                 |
| `hermes-tags.sse`      | An open model (Qwen) that writes `<tool_call>` tags in the text, with a trailing comma.                    |
| `fenced-json.sse`      | An open model (Llama) that writes the call as fenced JSON with Python values and `parameters`.             |
| `broken-arguments.sse` | Tool calls with no id and no index, arguments in a code fence with a trailing comma, and JSON in a string. |
| `error-midstream.sse`  | An OpenRouter error after the first text.                                                                  |
| `rate-limit.json`      | The body of a 429 answer.                                                                                  |
| `embeddings.json`      | `POST /embeddings`: two vectors, not in the order of the input.                                            |
