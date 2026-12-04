# @foreman-ts/provider-anthropic

The Anthropic provider of Foreman (ADR 0004). It streams the Messages API
(`POST /v1/messages`, `"stream": true`) and gives the chunks of the provider stream contract
of `@foreman-ts/protocol`. It uses `fetch` and no SDK, so it runs in Node and in a browser.

```ts
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'

const provider = new AnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY })
for await (const chunk of provider.stream({ model: 'claude-sonnet-4-5', messages })) {
  // thinking-delta, thinking-signature, text-delta, tool-call, usage, finish, error
}
```

- **Cache breakpoints.** A system block or a message with `cache: true` gets
  `cache_control: { type: 'ephemeral' }` on its last block. The context builder of
  `@foreman-ts/core` puts at most three breakpoints. `cacheTtl: '1h'` sets the time to live.
- **Usage.** `inputTokens` is all the input: new tokens, cache reads and cache writes.
  `cacheReadTokens` and `cacheWriteTokens` give the cache part.
- **Errors.** An HTTP error, an `error` event and a stream that stops early become an
  `error` chunk and `finish` with the reason `error`. A rate limit (429), an overload (529),
  a server error and an `overloaded_error` event have `retryAfterMs`, so the turn runner waits
  and tries again.
- **Options.** `baseURL` (a proxy or a gateway), `version`, `maxTokens` (the default when the
  request has none: 4096), `headers` (for example `anthropic-beta`) and `fetch`.

The Anthropic API has no embeddings endpoint, so this provider has no `embed`. For the memory,
use the embeddings of another provider (`OpenAIProvider` or `OllamaProvider`).

- **Thinking.** A `thinking_delta` becomes a `thinking-delta` chunk, and a `signature_delta`
  becomes a `thinking-signature` chunk. A `thinking` part of a request goes back as a
  `thinking` block with its signature, unchanged (the API checks the signature).
- **Extended thinking.** `thinking: { budgetTokens: 2048 }` sends
  `thinking: { type: 'enabled', budget_tokens: 2048 }`. The budget must be below the max
  tokens; else the provider throws an error. `thinking: 'adaptive'` sends
  `{ type: 'adaptive' }`, for the newer models that refuse a budget. With thinking, the
  request has no `temperature`, because the API refuses it (ADR 0191).

The tests use the recorded streams in
`recordings/` through `RecordedFetch`, with no network and no key.
