# WebLLM

`WebLLMProvider` of `@foreman-ts/provider-webllm` runs an open-weight model in the browser on
WebGPU, with `@mlc-ai/web-llm`. `@mlc-ai/web-llm` is an optional peer dependency: install it
in the app.

## Use it

```ts
import { LoopAgent } from '@foreman-ts/core'
import { WebLLMProvider } from '@foreman-ts/provider-webllm'

const model = 'Llama-3.1-8B-Instruct-q4f16_1-MLC'
const provider = new WebLLMProvider({ engine: () => loadEngine(model) })
const agent = new LoopAgent({ name: 'local', provider, model, tools })
```

`loadEngine` is a function of the app. It calls `CreateMLCEngine` or
`CreateWebWorkerMLCEngine` of `@mlc-ai/web-llm`, so the app chooses the worker and shows the
progress of the download (`initProgressCallback`). The provider calls the loader on the first
request only.

## Options

| Option            | Default  | What it does                                                                        |
| ----------------- | -------- | ----------------------------------------------------------------------------------- |
| `engine`          | required | A `WebLLMEngine` (`MLCEngine`, `WebWorkerMLCEngine`), or a function that loads one. |
| `name`            | `webllm` | The name of the provider.                                                           |
| `repairToolCalls` | `true`   | Repairs the tool calls of open models when the request has tools.                   |

## What the provider does

- The request goes to `engine.chat.completions.create` with `stream: true` and the usage. The
  system blocks become one system message. Images are data URLs.
- Tool calls need a model that WebLLM supports for function calls.
- The provider repairs tool calls with the code of `@foreman-ts/provider-openai` (ADR 0150).
  See [tool-call repair](openai.md#tool-call-repair). A call that the model wrote in its text
  gets a random `call_` id, and the finish reason is `tool-use`.
- The signal calls `interruptGenerate()` on the engine, and the stream throws an `AbortError`.

## Errors

An error of the engine, or of the loader, becomes an `error` chunk and a `finish` chunk with
the reason `error`. With `repairToolCalls: false`, arguments that are not a JSON object give an
`error` chunk too.

The tests of the package and of this page use a fake engine. No test ran on a GPU.
