# Ollama

`OllamaProvider` of `@foreman-ts/provider-ollama` streams the native Ollama API
(`POST /api/chat`, newline-delimited JSON). It also manages the models of the server and gives
embeddings. It uses `fetch` and no SDK.

For the OpenAI-compatible API of Ollama (`/v1`), use [`OpenAIProvider`](openai.md).

## Manage the models

This sample runs on recorded answers. In production, leave out `fetch`.

```ts
import { OllamaProvider } from '@foreman-ts/provider-ollama'

const ollama = new OllamaProvider({
  keepAlive: '10m',
  options: { num_ctx: 8192 },
  fetch: recorded.fetch,
})
for await (const progress of ollama.pull('qwen3:8b')) show(progress.status)
const models = await ollama.list()
await ollama.keepAlive('qwen3:8b', '30m')
await ollama.unload('qwen3:8b')
```

| Method                       | Endpoint             | What it does                                                             |
| ---------------------------- | -------------------- | ------------------------------------------------------------------------ |
| `pull(model)`                | `POST /api/pull`     | Pulls a model and gives each `PullProgress`. Throws when the pull fails. |
| `list()`                     | `GET /api/tags`      | Gives the local models (`OllamaModel`).                                  |
| `keepAlive(model, duration)` | `POST /api/generate` | Loads the model and keeps it in memory for the duration.                 |
| `unload(model)`              | `POST /api/generate` | Removes the model from memory (`keepAlive` with 0).                      |
| `embed(request)`             | `POST /api/embed`    | Gives one vector for each text. See below.                               |
| `stream(request)`            | `POST /api/chat`     | The `Provider` stream.                                                   |

## Chat and embeddings

```ts
const agent = new LoopAgent({ name: 'local', provider: ollama, model: 'qwen3:8b' })
const vectors = await ollama.embed({ model: 'nomic-embed-text', input: ['green tea'] })
```

`embed` sends the `keepAlive` option too. [Memory](../features/memory.md) uses it through
`providerEmbedder`.

The system blocks become one system message. Images go in `images`. A tool result is a `tool`
message with the `tool_name` of its call. `maxTokens` becomes `num_predict`. A tool call with
no id gets a random id. `OllamaProvider` does not repair tool calls.

## Options

| Option          | Default                  | What it does                                                                                 |
| --------------- | ------------------------ | -------------------------------------------------------------------------------------------- |
| `baseURL`       | `http://localhost:11434` | The server.                                                                                  |
| `keepAlive`     | the server default       | `keep_alive` of each chat and embed request: a duration (`'5m'`), seconds, 0 or -1 (always). |
| `options`       | none                     | More model options, for example `num_ctx`.                                                   |
| `headers`       | none                     | More headers.                                                                                |
| `newToolCallId` | a random `call_` id      | Makes the id of a tool call that has none.                                                   |
| `fetch`         | `globalThis.fetch`       | The fetch function. A test gives `RecordedFetch`.                                            |

## Errors

`stream` gives each failure as an `error` chunk and a `finish` chunk with the reason `error`.
It throws only when the signal aborts.

| Failure                                    | `retryAfterMs`                             |
| ------------------------------------------ | ------------------------------------------ |
| HTTP 429 or 5xx                            | The `retry-after` wait of the answer, or 0 |
| Other HTTP errors                          | None                                       |
| An `error` line in the stream              | None                                       |
| Tool-call arguments that are not JSON      | None                                       |
| A stream that stops before the `done` line | 0                                          |

`pull`, `list`, `keepAlive`, `unload` and `embed` throw an `HttpError` when the answer is not a
success.
