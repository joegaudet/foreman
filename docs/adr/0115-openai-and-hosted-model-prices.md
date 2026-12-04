# 0115: The prices of OpenAI and of hosted open models

Status: accepted, 2026-12-04. Wave 7, loop. Adds to ADR 0066.

## Context

`MODEL_PRICES` had only the Anthropic models. The same open model has another price on each
host, and often the same API id (`openai/gpt-oss-120b` on Groq and on Together AI). The
lookup of `priceOf` also takes the longest key that a model id contains, so `gpt-5` matched
`gpt-5.3`.

## Decision

- `MODEL_PRICES` has the Standard prices of OpenAI from the official price page, with the
  date in a comment. OpenAI has no cache write price, so the entries have no `cacheWrite`
  (a write costs the input price). `inputTokens` of the OpenAI provider includes the cached
  tokens, and `costOf` takes the cache reads out of it, so no token counts two times.
- `HOSTED_MODEL_PRICES` has one table for each host (`groq`, `together`, `fireworks`). Each
  table has only the models whose API id the price page shows. The turn runner uses the
  table whose key is the name of the provider, else `MODEL_PRICES`. A host sets the name
  with `new OpenAIProvider({ name: 'groq', ... })`.
- In `priceOf`, a `.` and a digit after a key is another version: `gpt-5.3` has no price.

## Consequences

The Together AI and Fireworks pages give model names, not API ids, so those tables have one
entry each. A host adds its own entries with `price` or its own table. The prices change
often: check them before you bill a user.
