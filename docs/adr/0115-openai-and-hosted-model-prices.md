# 0115: The prices of OpenAI and of hosted open models

Status: accepted, 2026-12-04. Wave 7, loop. Adds to ADR 0066.

## Context

`MODEL_PRICES` had only the Anthropic models. The same open model has another price on each
host, and sometimes the same API id (`openai/gpt-oss-120b`). The
lookup of `priceOf` also takes the longest key that a model id contains, so `gpt-5` matched
`gpt-5.3`.

## Decision

- `MODEL_PRICES` has the Standard prices of each OpenAI text model of the official price page
  (GPT-6, GPT-5, GPT-4.1, GPT-4o, o3 and the embedding models), with the date in a comment. OpenAI has no cache write price, so the entries have no `cacheWrite`
  (a write costs the input price). `inputTokens` of the OpenAI provider includes the cached
  tokens, and `costOf` takes the cache reads out of it, so no token counts two times.
- `HOSTED_MODEL_PRICES` has one table for each host (`groq`, `fireworks`). Each table
  has only the models whose API id an official page of the host shows. The turn runner uses the
  table whose key is the name of the provider, else `MODEL_PRICES`. A host sets the name
  with `new OpenAIProvider({ name: 'groq', ... })`.
- In `priceOf`, a `.` and a digit after a key is another version: `gpt-5.3` has no price.

## Consequences

Together AI has no table: its price page gives model names, and its model list does not show
the ids. Fireworks has one entry, whose id is on its model page. A host adds its own entries with `price` or its own table. The prices change
often: check them before you bill a user.
