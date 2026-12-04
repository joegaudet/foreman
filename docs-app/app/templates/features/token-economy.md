# Token economy

Foreman keeps the prompt small and the prompt cache warm (decision 26, ADR 0009). The
`LoopAgent` of `@foreman-ts/core` does each step below for you.

## The prompt cache layout

`buildRequest` puts the parts that change least first:

1. The system prompt and the rules.
2. The tools, sorted by name (a separate `tools` field).
3. The skill index: the name and the description of each skill.
4. The rolling summary of the earlier turns.
5. The history.

It puts a cache breakpoint at the end of the stable prefix, on the summary, and on the last
message: three breakpoints at most. `AnthropicProvider` sends them as `cache_control`.
OpenAI caches a prefix with no breakpoints. Do not put data that changes on each turn in the
system prompt. That breaks the cache on each turn.

The usage of a step has `cacheReadTokens` and `cacheWriteTokens`. `inputTokens` includes them.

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

new LoopAgent({ ...config, trim: { limit: 8000, store: new MemoryOutputStore() } })
```

A tool output longer than `limit` characters goes to the store. The model gets the start, a
handle, and the `fetch_output` tool to read the next part. The chat shows the handle on the
tool call.

## Retrieval memory

Old facts go to a memory store, and the agent recalls them when it needs them. The memories go
in the last user message, not in the system prompt, to keep the cache prefix. See
[memory](memory.md).

## Skills

The prompt has only the index of the skills. The model loads the full text of a skill with the
`load_skill` tool (`loadSkillTool` of `@foreman-ts/skills`). See [skills](skills-and-stores.md).
The Node server does not give `load_skill` to its agents yet.
