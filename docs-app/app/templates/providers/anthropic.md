# Anthropic

`AnthropicProvider` of `@foreman-ts/provider-anthropic` streams the Messages API
(`POST /v1/messages`). It uses `fetch` and no SDK, so it runs in Node and in a browser.

## Use it

This sample runs a turn on a recorded stream. In production, leave out `fetch`.

```ts
import { LoopAgent } from '@foreman-ts/core'
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'
import { RecordedFetch } from '@foreman-ts/test-support'

const recorded = new RecordedFetch([{ body: stream }])
const provider = new AnthropicProvider({ apiKey, cacheTtl: '1h', fetch: recorded.fetch })
const agent = new LoopAgent({ name: 'helper', provider, model: 'claude-sonnet-4-6' })
```

`stream` is the text of a server-sent event stream. The package has examples in
`packages/provider-anthropic/recordings/`.

## Options

| Option      | Default                     | What it does                                                 |
| ----------- | --------------------------- | ------------------------------------------------------------ |
| `apiKey`    | required                    | The `x-api-key` header.                                      |
| `baseURL`   | `https://api.anthropic.com` | The API, or a proxy or a gateway.                            |
| `version`   | `2023-06-01`                | The `anthropic-version` header.                              |
| `maxTokens` | `4096`                      | The max tokens of a request that has none. The API needs it. |
| `cacheTtl`  | the API default (5 minutes) | The time to live of each cache breakpoint: `5m` or `1h`.     |
| `headers`   | none                        | More headers, for example `anthropic-beta`.                  |
| `fetch`     | `globalThis.fetch`          | The fetch function. A test gives `RecordedFetch`.            |

## Cache breakpoints

A system block or a message with `cache: true` gets `cache_control` on its last block.
`buildRequest` of `@foreman-ts/core` puts three breakpoints at most. See
[the token economy](../features/token-economy.md).

The usage of a step has `cacheReadTokens` and `cacheWriteTokens`. `inputTokens` includes them.

## Thinking blocks

The provider maps the thinking blocks of the model (ADR 0102):

| From the API      | Chunk                | In the history                         |
| ----------------- | -------------------- | -------------------------------------- |
| `thinking_delta`  | `thinking-delta`     | The text of the `thinking` part        |
| `signature_delta` | `thinking-signature` | The `signature` of the `thinking` part |

`LoopAgent` keeps each signed thinking block first in the assistant message. The next request
sends it back unchanged, because the API checks the signature in a tool loop. `modelHistory`
keeps the signed thinking parts of the stored history. It drops a thinking part with no
signature.

The request body has no `thinking` field. `AnthropicProvider` has no option to turn on
extended thinking yet.

## Embeddings

The Anthropic API has no embeddings endpoint, so `AnthropicProvider` has no `embed`. For
[memory](../features/memory.md), use the embeddings of [OpenAI](openai.md) or
[Ollama](ollama.md).

## Errors

The provider gives each failure as an `error` chunk and a `finish` chunk with the reason
`error`. It throws only when the signal aborts.

| Failure                                                     | `retryAfterMs`                             |
| ----------------------------------------------------------- | ------------------------------------------ |
| HTTP 429, 529 or 5xx                                        | The `retry-after` wait of the answer, or 0 |
| Other HTTP errors                                           | None                                       |
| `overloaded_error`, `rate_limit_error` or `api_error` event | 0                                          |
| Other `error` events                                        | None                                       |
| A stream that stops before `message_stop`                   | 0                                          |

With `retryAfterMs` and no output yet, `LoopAgent` waits and tries again (see `retry` in
[agents and providers](../features/agents-and-providers.md)).
