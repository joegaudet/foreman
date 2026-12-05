# 0116: The LLM judge and the eval config

Status: accepted, 2026-12-04. Wave 7, loop. Adds to ADR 0068.

## Context

The eval runner had only checks that read the run. Wave 7 asks for an LLM judge and a clean
API for the `foreman eval` command of the CLI agent.

## Decision

- `Check.test` can give a promise. It can also give a verdict with a cost
  (`{ pass, message, costUsd }`). The runner runs the checks of a case in order.
- `llmJudge({ provider, model, rubric, price? })` asks a judge model with temperature 0. The
  question, the tool calls and the answer go in one user message under headings, and the
  system prompt says that they are data. The verdict is the first JSON object of the answer
  with a boolean `pass`. No verdict, or an error, fails the check.
- The cost of the judge is in `costUsd` of the check result and in `judgeCostUsd` of the
  report. `costUsd` of a case and of the report stays the cost of the agent.
- `runEval(config)` takes cases with checks as data (`CheckSpec`, with a `type`), and an
  optional `judge: { provider, model }`. It checks each spec before a case runs. `runEvals`
  stays the API with check objects.

## Consequences

The CLI reads a file, makes the provider objects, and calls `runEval`. The judge is a model:
its verdict can change between runs, so use it for quality, not as the only gate.
