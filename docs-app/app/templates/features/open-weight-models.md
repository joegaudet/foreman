# Open-weight models

Foreman runs open-weight models in three ways: on a local server, on a hosted service, and in
the browser.

## Local servers

Ollama, vLLM and llama.cpp have an OpenAI-compatible API. Use `OpenAIProvider` with the base
URL of the server. With no `apiKey`, the provider sends no authorization header.

```ts
import { OPENAI_COMPATIBLE_BASE_URLS, OpenAIProvider } from '@foreman-ts/provider-openai'

const vllm = new OpenAIProvider({ name: 'vllm', baseURL: OPENAI_COMPATIBLE_BASE_URLS.vllm })
const llamaCpp = new OpenAIProvider({
  name: 'llama.cpp',
  baseURL: OPENAI_COMPATIBLE_BASE_URLS.llamacpp,
})
```

`OPENAI_COMPATIBLE_BASE_URLS` has the base URL of OpenAI, OpenRouter, Ollama, vLLM, llama.cpp,
Groq, Together and Fireworks, with the keys `openai`, `openrouter`, `ollama`, `vllm`,
`llamacpp`, `groq`, `together` and `fireworks`.

### The native Ollama API

`OllamaProvider` uses `POST /api/chat` and manages the models of the server:

```ts
import { OllamaProvider } from '@foreman-ts/provider-ollama'

const ollama = new OllamaProvider({ keepAlive: '10m', options: { num_ctx: 8192 } })
for await (const progress of ollama.pull('qwen3:8b')) console.log(progress.status)
await ollama.keepAlive('qwen3:8b', '30m')
const models = await ollama.list()
await ollama.unload('qwen3:8b')
```

## Hosted open models

Groq, Together, Fireworks and OpenRouter have OpenAI-compatible endpoints. Use
`OpenAIProvider` with the base URL and the key. `extraBody` adds fields to the body, for
example the provider routing of OpenRouter.

## Tool-call repair

Open models do not always follow the tool-call format. When the request has tools,
`OpenAIProvider` repairs these outputs (`repairToolCalls: false` stops it):

- Arguments that are not valid JSON: code fences, text around the object, trailing commas,
  single quotes, Python values, brackets that are not closed, and JSON in a JSON string.
- Calls in the text: `<tool_call>` tags (Hermes, Qwen), `[TOOL_CALLS]` (Mistral),
  `<|python_tag|>` (Llama), and a JSON object at the start of the answer.
- Calls with no id get a random id. A `stop` finish with calls becomes `tool-use`.

`WebLLMProvider` and `OllamaProvider` do not repair tool calls.

## In the browser

`WebLLMProvider` runs a model in the browser on WebGPU with `@mlc-ai/web-llm`, an optional peer
dependency. The app chooses the model, the worker and the progress UI:

```ts
import { CreateMLCEngine } from '@mlc-ai/web-llm'
import { LoopAgent } from '@foreman-ts/core'
import { WebLLMProvider } from '@foreman-ts/provider-webllm'

const model = 'Llama-3.1-8B-Instruct-q4f16_1-MLC'
const provider = new WebLLMProvider({
  engine: () => CreateMLCEngine(model, { initProgressCallback: report => show(report.text) }),
})
const agent = new LoopAgent({ name: 'local', provider, model })
```

The tests of WebLLM use a fake engine. No test ran on a GPU.
