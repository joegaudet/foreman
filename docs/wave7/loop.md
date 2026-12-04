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
