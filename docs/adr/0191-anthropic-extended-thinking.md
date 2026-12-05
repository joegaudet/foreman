# 0191: Extended thinking in the Anthropic provider

Status: accepted, 2026-12-04. Wave 7d, server2. It adds to ADR 0102.

## Context

ADR 0102 reads the thinking blocks of a stream and sends them back. The provider could not ask
for thinking: the request had no `thinking` field.

## Decision

- `AnthropicProviderOptions.thinking` is `{ budgetTokens }` or `'adaptive'`. The first sends
  `thinking: { type: 'enabled', budget_tokens }`. The second sends `{ type: 'adaptive' }`, for
  the newer models that refuse a budget.
- The option is on the provider, not on `ProviderRequest`: the contract stays the same for the
  other providers.
- `toAnthropicBody` throws an error when the budget is not below `max_tokens`, because the API
  refuses such a request.
- With thinking, the body has no `temperature`, because the API refuses a temperature with
  thinking.
- The recording `thinking.sse` follows the documented stream format. It is not from a live
  account.

## Consequences

A host turns thinking on for each provider. The thinking chunks go through the runner and the
history as in ADR 0102. The Ruby and Python providers do not have the option yet.
