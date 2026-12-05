# OpenAI and OpenAI-compatible servers

`OpenAIProvider` of `@foreman-ts/provider-openai` streams the chat completions API
(`POST {baseURL}/chat/completions`). It calls OpenAI and each server with an OpenAI-compatible
API: OpenRouter, vLLM, llama.cpp, the `/v1` API of Ollama, and hosted open models. It uses
`fetch` and no SDK, so it runs in Node and in a browser.

## Use it

This sample runs an open model on Groq, on a recorded stream. In production, leave out `fetch`.
`stream` is the text of a server-sent event stream. The package has examples in
`packages/provider-openai/recordings/`.

```ts
import { LoopAgent } from '@foreman-ts/core'
import { OPENAI_COMPATIBLE_BASE_URLS, OpenAIProvider } from '@foreman-ts/provider-openai'
import { RecordedFetch } from '@foreman-ts/test-support'

const recorded = new RecordedFetch([{ body: stream }])
const groq = new OpenAIProvider({
  name: 'groq',
  apiKey,
  baseURL: OPENAI_COMPATIBLE_BASE_URLS.groq,
  fetch: recorded.fetch,
})
const agent = new LoopAgent({ name: 'helper', provider: groq, model: 'openai/gpt-oss-120b' })
```

The `name` of the provider selects the price table: `groq` and `fireworks` use their table of
`HOSTED_MODEL_PRICES`, and other names use `MODEL_PRICES`. See
[the token economy](../features/token-economy.md).

## Options

| Option            | Default             | What it does                                                                    |
| ----------------- | ------------------- | ------------------------------------------------------------------------------- |
| `name`            | `openai`            | The name of the provider. It selects the price table.                           |
| `apiKey`          | none                | The bearer token. With no key, the provider sends no `authorization` header.    |
| `baseURL`         | the OpenAI API      | The server. See the table below.                                                |
| `headers`         | none                | More headers, for example `HTTP-Referer` and `X-Title` for OpenRouter.          |
| `extraBody`       | none                | More fields of the body, for example the provider routing of OpenRouter.        |
| `maxTokensField`  | `max_tokens`        | `max_completion_tokens` for the new OpenAI models.                              |
| `streamUsage`     | `true`              | Sends `stream_options.include_usage`. Set `false` for a server that refuses it. |
| `repairToolCalls` | `true`              | Repairs the tool calls of open models. See below.                               |
| `newToolCallId`   | a random `call_` id | Makes the id of a tool call that has none.                                      |
| `fetch`           | `globalThis.fetch`  | The fetch function. A test gives `RecordedFetch`.                               |

## The servers

`OPENAI_COMPATIBLE_BASE_URLS` has the base URL of each known server:

| Key          | Base URL                                |
| ------------ | --------------------------------------- |
| `openai`     | `https://api.openai.com/v1`             |
| `openrouter` | `https://openrouter.ai/api/v1`          |
| `ollama`     | `http://localhost:11434/v1`             |
| `vllm`       | `http://localhost:8000/v1`              |
| `llamacpp`   | `http://localhost:8080/v1`              |
| `groq`       | `https://api.groq.com/openai/v1`        |
| `together`   | `https://api.together.xyz/v1`           |
| `fireworks`  | `https://api.fireworks.ai/inference/v1` |

For a local server (vLLM, llama.cpp, Ollama), give `name` and `baseURL` and no `apiKey`. For
the native Ollama API, with pull and keep-alive, use [`OllamaProvider`](ollama.md).

The system blocks become one system message. OpenAI caches a prefix with no breakpoints, so
the provider ignores the `cache` marks. `inputTokens` includes the cache reads, and
`cacheReadTokens` is `prompt_tokens_details.cached_tokens`.

## Tool-call repair

Open models do not always follow the tool-call format. When the request has tools, the
provider repairs these outputs:

- Arguments that are not valid JSON: code fences, text around the object, trailing commas,
  single quotes, Python values, brackets that are not closed, and JSON in a JSON string.
- Calls in the text: `<tool_call>` tags (Hermes, Qwen), `[TOOL_CALLS]` (Mistral),
  `<|python_tag|>` (Llama), and a JSON object or list at the start of the answer. Each call
  must name a tool of the request.
- A call with no id gets a random id. A `stop` finish with calls becomes `tool-use`.

From the start of a possible call, the provider holds the text until the end of the answer.
Held text with no valid call goes out as text. `WebLLMProvider` uses the same repair code.

## Embeddings

`OpenAIProvider` implements `EmbeddingProvider` with `POST {baseURL}/embeddings` (ADR 0112).
Each OpenAI-compatible server with that route works too.

```ts
const openai = new OpenAIProvider({ apiKey, fetch: recorded.fetch })
const vectors = await openai.embed({ model: 'text-embedding-3-small', input: ['green tea'] })
```

`embed` gives one vector for each text, in the order of the input. It throws an `HttpError`
when the request fails. [Memory](../features/memory.md) uses it through `providerEmbedder`.

## Errors

`stream` gives each failure as an `error` chunk and a `finish` chunk with the reason `error`.
It throws only when the signal aborts.

| Failure                                         | `retryAfterMs`                             |
| ----------------------------------------------- | ------------------------------------------ |
| HTTP 429 or 5xx                                 | The `retry-after` wait of the answer, or 0 |
| Other HTTP errors                               | None                                       |
| An `error` object in the stream (OpenRouter)    | 0                                          |
| A stream that stops before `[DONE]` or a finish | 0                                          |
| Arguments that are not JSON, after the repair   | None                                       |
