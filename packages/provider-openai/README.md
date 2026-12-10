# @foreman-ts/provider-openai

The OpenAI provider of Foreman (ADR 0004). It streams the chat completions API
(`POST /chat/completions`, `"stream": true`) of OpenAI and of each OpenAI-compatible endpoint,
and gives the chunks of the provider stream contract of `@foreman-ts/protocol`. It uses
`fetch` and no SDK, so it runs in Node and in a browser.

```ts
import { OPENAI_COMPATIBLE_BASE_URLS, OpenAIProvider } from '@foreman-ts/provider-openai'

const openai = new OpenAIProvider({ apiKey: process.env.OPENAI_API_KEY })
const openrouter = new OpenAIProvider({
  name: 'openrouter',
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: OPENAI_COMPATIBLE_BASE_URLS.openrouter,
  headers: { 'X-Title': 'My app' },
})
const vllm = new OpenAIProvider({ name: 'vllm', baseURL: OPENAI_COMPATIBLE_BASE_URLS.vllm })
```

`OPENAI_COMPATIBLE_BASE_URLS` has the base URL of OpenAI, OpenRouter, Ollama, vLLM, llama.cpp,
Groq, Together and Fireworks. With no `apiKey`, the provider sends no authorization header.

## Tool-call repair

Open models do not always follow the tool-call format. When the request has tools, the
provider repairs these outputs (`repairToolCalls: false` stops it):

- Arguments that are not valid JSON: a code fence, text around the object, trailing commas,
  single quotes, Python values (`True`, `False`, `None`), brackets that are not closed, and
  JSON in a JSON string.
- Calls in the text: `<tool_call>` tags (Hermes, Qwen), `[TOOL_CALLS]` (Mistral),
  `<|python_tag|>` (Llama), and a JSON object or list at the start of the answer, in a code
  fence or not. Each call must name a tool of the request, with `arguments`, `parameters` or
  `input`.
- Calls with no id get a random id. A `stop` finish with calls becomes `tool-use`.

Plain text goes out at once. From the start of a possible call, the provider holds the text
until the end of the answer. If the held text has no valid call, it goes out as text.

## Embeddings

`embed({ model, input, dimensions })` posts to `/embeddings` and gives one vector for each
text, in the order of the input. It throws an `HttpError` when the request fails. The memory
package uses it through `providerEmbedder`.

```ts
const vectors = await provider.embed({ model: 'text-embedding-3-small', input: ['green tea'] })
```

## Other behavior

- **System prompt.** The system blocks become one system message. OpenAI caches a prefix
  without breakpoints, so the provider ignores the `cache` marks.
- **Tool results.** Each result is a `tool` message just after the assistant message. An
  error result starts with `Error: `.
- **Usage.** `inputTokens` is `prompt_tokens` (cache reads are in it), and
  `cacheReadTokens` is `prompt_tokens_details.cached_tokens`. Set `streamUsage: false` for a
  server that refuses `stream_options`.
- **Errors.** An HTTP error, an `error` object in the stream (OpenRouter) and a stream that
  stops early become an `error` chunk and `finish` with the reason `error`. A rate limit, a
  server error and a stream error have `retryAfterMs`, so the turn runner can try again.
- **Options.** `maxTokensField` (`max_tokens` or `max_completion_tokens`), `extraBody` (for
  example OpenRouter provider routing), `headers`, `newToolCallId` and `fetch`.

The tests use the recorded streams in `recordings/` through `RecordedFetch`, with no network
and no key.
