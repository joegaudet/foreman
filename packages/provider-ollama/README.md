# @foreman-ts/provider-ollama

The native Ollama provider of Foreman (ADR 0004). It streams `POST /api/chat` (NDJSON) and
gives the chunks of the provider stream contract of `@foreman-ts/protocol`. It also manages
the models of the server. It uses `fetch` and no SDK.

```ts
import { OllamaProvider } from '@foreman-ts/provider-ollama'

const ollama = new OllamaProvider({ keepAlive: '10m', options: { num_ctx: 8192 } })

for await (const progress of ollama.pull('qwen3:8b')) console.log(progress.status)
await ollama.keepAlive('qwen3:8b', '30m') // load it now and keep it in memory
const models = await ollama.list()

for await (const chunk of ollama.stream({ model: 'qwen3:8b', messages })) {
  // text-delta, tool-call, usage, finish, error
}
await ollama.unload('qwen3:8b')
```

- **Chat.** The system blocks become one system message. Images go in `images`. A tool
  result is a `tool` message with the `tool_name` of its call. `maxTokens` is `num_predict`.
- **Tool calls.** Ollama sends each call as an object. A call with no id gets a random id
  (`newToolCallId` changes it). A turn with calls finishes with `tool-use`.
- **Usage.** `prompt_eval_count` and `eval_count` of the last line.
- **Errors.** An HTTP error, an `error` line and a stream that stops before the last line
  become an `error` chunk and `finish` with the reason `error`.
- **Embeddings.** `embed({ model, input, dimensions })` posts to `/api/embed` with the
  `keepAlive` option, and gives one vector for each text. It throws when the request fails.
- **Models.** `pull(model)` gives the progress and throws when the pull fails. `list()` gives
  the local models. `keepAlive(model, duration)` loads a model and keeps it in memory;
  `unload(model)` removes it. The `keepAlive` option sets `keep_alive` on each chat request.

For the OpenAI-compatible API of Ollama (`/v1`), use `@foreman-ts/provider-openai`. The tests
use the recorded streams in `recordings/` through `RecordedFetch`, with no network.
