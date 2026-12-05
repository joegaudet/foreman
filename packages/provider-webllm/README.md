# @foreman-ts/provider-webllm

The WebLLM provider of Foreman (ADR 0004, ADR 0046): open-weight models in the browser on
WebGPU, with `@mlc-ai/web-llm` (an optional peer dependency). `WebLLMProvider` is a `Provider`,
so a `LoopAgent` runs on it.

```ts
import { CreateMLCEngine } from '@mlc-ai/web-llm'
import { LoopAgent } from '@foreman-ts/core'
import { WebLLMProvider } from '@foreman-ts/provider-webllm'

const model = 'Llama-3.1-8B-Instruct-q4f16_1-MLC'
const provider = new WebLLMProvider({
  // A loader runs on the first request only.
  engine: () => CreateMLCEngine(model, { initProgressCallback: report => show(report.text) }),
})
const agent = new LoopAgent({ name: 'local', provider, model })
```

- `engine` takes an engine (`MLCEngine`, `WebWorkerMLCEngine`) or a function that loads one.
  The app chooses the model, the worker and the progress UI.
- The request goes to `engine.chat.completions.create` with `stream: true` and the usage. The
  system blocks become one system message. Images are data URLs.
- The chunks give text, tool calls (the pieces of each call are joined), the usage and the
  finish reason. Tool calls need a model that WebLLM supports for function calls.
- When the request has tools, the provider repairs the tool calls of open models (ADR 0019,
  ADR 0150): almost-JSON arguments, and calls that the model wrote in its text (`<tool_call>`,
  `[TOOL_CALLS]`, `<|python_tag|>` or JSON). The repair code is the code of
  `@foreman-ts/provider-openai`. Set `repairToolCalls: false` to turn it off.
- An error of the engine is an `error` chunk, then `finish` with the reason `error`. The
  signal calls `interruptGenerate()` and the stream throws an `AbortError`.

The tests need no GPU. They use a fake engine that plays the chunks in `recordings/`. The
recordings follow the OpenAI chunk format that WebLLM gives. They do not come from a live
WebLLM engine.
