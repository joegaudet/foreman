# Token economy

Foreman keeps the prompt small and the prompt cache warm (decision 26, ADR 0009). It counts the
tokens and the cost of each step, and budgets stop a run. `LoopAgent` of `@foreman-ts/core`
does each step below for you.

## The prompt cache layout

`buildRequest` puts the parts that change least first:

1. The system prompt and the rules.
2. The tools, sorted by name (a separate `tools` field).
3. The skill index: the name and the description of each skill.
4. The rolling summary of the earlier turns.
5. The history.

It puts a cache breakpoint at the end of the stable prefix, on the summary, and on the last
message: three breakpoints at most. `AnthropicProvider` sends them as `cache_control`.
OpenAI caches a prefix with no breakpoints. Keep the system prompt the same on each turn:
data that changes in it breaks the cache.

The usage of a step has `cacheReadTokens` and `cacheWriteTokens`. `inputTokens` includes them.

## Prices and cost

The runner gives each step a cost in US dollars with `costOf(price, usage)`. It finds the price
of the model with `priceOf(model, table)`:

| Provider `name`     | Table                               |
| ------------------- | ----------------------------------- |
| `groq`, `fireworks` | That table of `HOSTED_MODEL_PRICES` |
| Each other name     | `MODEL_PRICES`                      |

`MODEL_PRICES` has the list prices of the Anthropic models and of the OpenAI text and embedding
models (ADR 0115). `HOSTED_MODEL_PRICES` has one table for each host, because an open model has
another price on each host. `priceOf` takes the exact id, or else the longest key that is a
full part of the id (`anthropic.claude-opus-5-5`). A `.` and a digit after a key is another
version: `gpt-5.3` has no price.

A model with no entry costs 0. Give your own price with `price` (US dollars for one million
tokens), or `price: null` to turn the cost off:

```ts
const agent = new LoopAgent({ ...config, price: { input: 2, output: 10, cacheRead: 0.2 } })
```

With no `cacheRead` or `cacheWrite`, a cache token costs the input price. OpenAI has no cache
write price. The prices change often: check them before you bill a user.

## Token and cost totals

| Where                                 | Totals                                                     |
| ------------------------------------- | ---------------------------------------------------------- |
| The `usage` event of each step        | `usage` and `costUsd` of the step                          |
| `TurnResult` (the `done` event)       | `usage`, `costUsd` and `steps` of the turn                 |
| The `turn` resource                   | `usage` and `costUsd`                                      |
| The `session` resource                | `usage` and `costUsd` of all the turns (ADR 0101)          |
| The `budget` resource                 | `used`: the tokens, the cost and the steps                 |
| `CostTracker` of `@foreman-ts/server` | The totals of each session, user, agent and turn (`costs`) |

The Node server keeps the totals of the resources up to date. `CostTracker` keeps its totals in
memory. Give `onCost` to write each entry to your own store. The cost of embedding requests is
not in the totals (ADR 0112).

## Budgets

A `Budget` of `@foreman-ts/core` has limits for a scope. The runner checks each budget before
each step and adds the usage of each step to it.

```ts
import { Budget, LoopAgent } from '@foreman-ts/core'

const session = new Budget({ scope: 'session', maxCostUsd: 2, used: stored })
const agent = new LoopAgent({ ...config, budgets: [session] })
```

| Limit             | The run stops when                       |
| ----------------- | ---------------------------------------- |
| `maxInputTokens`  | `used.inputTokens` gets to the limit     |
| `maxOutputTokens` | `used.outputTokens` gets to the limit    |
| `maxCostUsd`      | `used.costUsd` gets to the limit         |
| `maxSteps`        | `used.steps` gets to the limit           |
| `timeoutMs`       | the run takes longer than the limit (ms) |

`used` is the usage before this run, for example from the budget resource. When a limit is
reached, the turn fails with the error `The budget is exceeded: <limit>.` After `timeoutMs`,
the turn fails with `The turn timed out.` Read `session.used` after the run, and keep it.

On the Node server, a session can have a `budget` resource (ADR 0121). Before an agent turn,
the server checks `used` against the limits. When a limit is reached, the answer is 429
`budget-exceeded`, and the server makes no turn. The answer has no `Retry-After`, because a
budget has no reset time. A user turn does not use the budget. The server check stops the next
turn. The budgets of a `LoopAgent` stop a run between two steps.

## Rolling summaries

```ts
import { LoopAgent, providerSummarizer } from '@foreman-ts/core'

const agent = new LoopAgent({
  ...config,
  summary: {
    thresholdTokens: 24_000,
    keepTokens: 8_000,
    summarize: providerSummarizer(cheapProvider, { model: 'claude-haiku-4-5' }),
  },
})
```

When the messages after the summary have more estimated tokens than `thresholdTokens`, the
runner summarizes the old messages and keeps the recent ones (`keepTokens`, default half the
threshold). The `done` result has the `summary` for the next turn.

## Trimmed tool output

```ts
import { MemoryOutputStore } from '@foreman-ts/core'

const agent = new LoopAgent({
  ...config,
  trim: { limit: 8000, store: new MemoryOutputStore() },
})
```

A tool output longer than `limit` characters goes to the store. The model gets the start, a
handle, and the `fetch_output` tool to read the next part. The chat shows the handle on the
tool call.

## Retrieval memory and skills

Old facts go to a memory store, and the agent recalls them when it needs them. The memories go
in the last user message, so the cache prefix stays the same. See [memory](memory.md).

The prompt has only the index of the skills. The model loads the full text of a skill with the
`load_skill` tool. The Node server gives `load_skill` to each agent with a skill index. See
[skills](skills-and-stores.md).
