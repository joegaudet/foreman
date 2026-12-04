# Wave 7: loop

- [ADR 0110](../adr/0110-tool-argument-checks.md): the JSON Schema check of tool arguments,
  before the approval.
- [ADR 0111](../adr/0111-load-skill-and-remember-tools.md): the `load_skill` tool with its
  `run`, and the `remember` tool of the memory.
- [ADR 0112](../adr/0112-embeddings-on-providers.md): `EmbeddingProvider` in core, `embed` on
  the OpenAI and Ollama providers (Anthropic has none), and `providerEmbedder` in memory.
- [ADR 0113](../adr/0113-tool-results-in-the-model-history.md): `modelHistory` and
  `storedMessage`, the tool calls and results of the stored history for the model.
- [ADR 0114](../adr/0114-scripted-agent-and-conformance-modes.md): `ScriptedAgent` stays in
  core; `conformanceAgent` serves the `wait`, `reply` and `ask` modes.
- [ADR 0115](../adr/0115-openai-and-hosted-model-prices.md): OpenAI prices in `MODEL_PRICES`,
  and `HOSTED_MODEL_PRICES` with one table for each host.
- [ADR 0116](../adr/0116-llm-judge-and-eval-config.md): async checks, `llmJudge`, and
  `runEval(config)` with checks as data.

## Not done

- **Anthropic thinking blocks in the history.** The provider contract of
  `@foreman-ts/protocol` (`packages/protocol/src/provider.ts`) has no thinking part. Wave 7a
  added `thinking` only to `MessagePart`. The loop agent needs, in protocol:
  - `{ type: 'thinking'; text: string; signature: string }` in `ContentPart`;
  - a chunk `{ type: 'thinking-delta'; text: string }` and a chunk
    `{ type: 'thinking-signature'; signature: string }` in `ProviderChunk` and
    `PROVIDER_CHUNK_TYPES` (Anthropic sends `thinking_delta` and `signature_delta`).

  With them, the Anthropic provider maps the blocks both ways, the runner keeps them first in
  the assistant message, `modelHistory` keeps them, and `conformanceAgent` `reply` adds the
  `thinking` part.

- **`ScriptedAgent` in `test-support`.** See ADR 0114.

## Wiring for the Node server

- Agent factory: `conformanceAgent(name, config.conformance)` for an agent with
  `config.conformance`.
- History: `storedMessage` in place of `messageOf`, and `modelHistory` with a lookup of the
  `tool-call` resources in place of `providerHistory`.
- Tools: `loadSkillRunner(() => activations)` when the agent has a skill index, and
  `rememberTool` next to `recallTool` when memory is on.
- Memory: `providerEmbedder` for a store when the provider has `embed`.
