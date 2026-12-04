# Recordings

Each file is the body of one answer of the native Ollama API. The tests give the bytes to the
provider through `RecordedFetch`. The files follow the documented format of the API. They are
not from a live server.

| File                   | What it shows                                                           |
| ---------------------- | ----------------------------------------------------------------------- |
| `chat-text.ndjson`     | `POST /api/chat`: a text answer, then the counts of the last line.      |
| `chat-tools.ndjson`    | Thinking, then two tool calls, one with no id; `done_reason` is `stop`. |
| `chat-length.ndjson`   | An answer that stops at the token limit.                                |
| `chat-error.ndjson`    | An error line after the first text.                                     |
| `model-not-found.json` | The body of a 404 answer.                                               |
| `pull.ndjson`          | `POST /api/pull`: the progress of a pull.                               |
| `pull-error.ndjson`    | A pull that fails.                                                      |
| `tags.json`            | `GET /api/tags`: the local models.                                      |
| `embed.json`           | `POST /api/embed`: two vectors.                                         |
