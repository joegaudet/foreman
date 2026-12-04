// The WebLLM provider (ADR 0004, ADR 0046): open-weight models in the browser on WebGPU, with
// @mlc-ai/web-llm. WebLLM has an OpenAI-style chat completion API, so the provider maps the
// request to it and reads the chunks. The app gives the engine (or a loader of it), so the
// app chooses the model, the worker and the progress UI. A loader runs one time.
import type {
  ChatCompletionChunk,
  ChatCompletionContentPart,
  ChatCompletionMessageParam,
  ChatCompletionMessageToolCall,
  ChatCompletionRequestStreaming,
  ChatCompletionTool,
} from '@mlc-ai/web-llm'
import type {
  FinishReason,
  JsonObject,
  JsonValue,
  ProviderChunk,
  ProviderRequest,
} from '@foreman-ts/protocol'
import { isAbortError } from '@foreman-ts/core'
import type { Provider, StreamOptions } from '@foreman-ts/core'
import { TextToolCallScanner, repairArguments } from '@foreman-ts/provider-openai'

/** The part of a WebLLM engine (`MLCEngine`, `WebWorkerMLCEngine`) that the provider uses. */
export interface WebLLMEngine {
  chat: {
    completions: {
      create(request: ChatCompletionRequestStreaming): Promise<AsyncIterable<ChatCompletionChunk>>
    }
  }
  interruptGenerate(): void
}

export interface WebLLMProviderConfig {
  /** The engine, or a function that loads it (for example with `CreateMLCEngine`). */
  engine: WebLLMEngine | (() => Promise<WebLLMEngine>)
  name?: string
  /**
   * Repair the tool calls of open models (ADR 0019): almost-JSON arguments, and calls that the
   * model wrote in its text. The default is true when the request has tools.
   */
  repairToolCalls?: boolean
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function toJson(value: unknown): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (Array.isArray(value)) return value.map(toJson)
  if (isRecord(value)) return toJsonObject(value)
  return null
}

function toJsonObject(value: Record<string, unknown>): JsonObject {
  const out: JsonObject = {}
  for (const [key, item] of Object.entries(value)) if (item !== undefined) out[key] = toJson(item)
  return out
}

/** A random tool-call id: `call_` and 24 hex characters (ADR 0015). */
function newToolCallId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return `call_${[...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')}`
}

/** The WebLLM request of a Foreman request. The system blocks become one system message. */
export function toWebLLMRequest(request: ProviderRequest): ChatCompletionRequestStreaming {
  const messages: ChatCompletionMessageParam[] = []
  const system = (request.system ?? []).map(block => block.text).join('\n\n')
  if (system !== '') messages.push({ role: 'system', content: system })
  for (const message of request.messages) {
    if (message.role === 'assistant') {
      const text = message.content.flatMap(p => (p.type === 'text' ? [p.text] : [])).join('')
      const calls: ChatCompletionMessageToolCall[] = message.content.flatMap(part =>
        part.type === 'tool-call'
          ? [
              {
                id: part.id,
                type: 'function' as const,
                function: { name: part.name, arguments: JSON.stringify(part.arguments) },
              },
            ]
          : [],
      )
      messages.push({
        role: 'assistant',
        content: text,
        ...(calls.length ? { tool_calls: calls } : {}),
      })
      continue
    }
    for (const part of message.content)
      if (part.type === 'tool-result')
        messages.push({ role: 'tool', tool_call_id: part.id, content: part.result })
    const parts: ChatCompletionContentPart[] = []
    for (const part of message.content) {
      if (part.type === 'text') parts.push({ type: 'text', text: part.text })
      if (part.type === 'image')
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${part.mediaType};base64,${part.data}` },
        })
    }
    if (parts.length === 0) continue
    const onlyText = parts.every(part => part.type === 'text')
    messages.push({
      role: 'user',
      content: onlyText
        ? parts.map(part => (part.type === 'text' ? part.text : '')).join('')
        : parts,
    })
  }
  const tools: ChatCompletionTool[] = (request.tools ?? []).map(tool => ({
    type: 'function',
    function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
  }))
  return {
    model: request.model,
    stream: true,
    stream_options: { include_usage: true },
    messages,
    ...(tools.length ? { tools } : {}),
    ...(request.maxTokens === undefined ? {} : { max_tokens: request.maxTokens }),
    ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
  }
}

const FINISH: Record<string, FinishReason> = {
  stop: 'stop',
  length: 'max-tokens',
  tool_calls: 'tool-use',
  abort: 'cancelled',
}

function abortError(): Error {
  const error = new Error('The operation was aborted')
  error.name = 'AbortError'
  return error
}

function strictArguments(text: string): JsonObject | undefined {
  let value: unknown
  try {
    value = text.trim() === '' ? {} : JSON.parse(text)
  } catch {
    return undefined
  }
  return isRecord(value) ? toJsonObject(value) : undefined
}

interface OpenCall {
  id: string
  name: string
  args: string
}

/** A Foreman provider on a WebLLM engine. */
export class WebLLMProvider implements Provider {
  readonly name: string
  #config: WebLLMProviderConfig
  #engine: Promise<WebLLMEngine> | null = null

  constructor(config: WebLLMProviderConfig) {
    this.name = config.name ?? 'webllm'
    this.#config = config
  }

  /** The engine. A loader runs on the first request only. */
  engine(): Promise<WebLLMEngine> {
    const engine = this.#config.engine
    this.#engine ??= typeof engine === 'function' ? engine() : Promise.resolve(engine)
    return this.#engine
  }

  async *stream(
    request: ProviderRequest,
    options: StreamOptions = {},
  ): AsyncGenerator<ProviderChunk> {
    const signal = options.signal
    if (signal?.aborted) throw abortError()
    let engine: WebLLMEngine | null = null
    const onAbort = () => engine?.interruptGenerate()
    signal?.addEventListener('abort', onAbort, { once: true })
    const calls = new Map<number, OpenCall>()
    const repair = this.#config.repairToolCalls !== false && (request.tools?.length ?? 0) > 0
    const scanner = repair
      ? new TextToolCallScanner(new Set(request.tools?.map(t => t.name)))
      : null
    let finish: FinishReason | null = null
    try {
      engine = await this.engine()
      const chunks = await engine.chat.completions.create(toWebLLMRequest(request))
      for await (const chunk of chunks) {
        if (signal?.aborted) throw abortError()
        if (chunk.usage)
          yield {
            type: 'usage',
            inputTokens: chunk.usage.prompt_tokens,
            outputTokens: chunk.usage.completion_tokens,
          }
        for (const choice of chunk.choices) {
          const delta = choice.delta
          const text = delta.content && scanner ? scanner.push(delta.content) : delta.content
          if (text) yield { type: 'text-delta', text }
          for (const call of delta.tool_calls ?? []) {
            const open = calls.get(call.index) ?? { id: '', name: '', args: '' }
            if (call.id) open.id = call.id
            if (call.function?.name) open.name = call.function.name
            if (call.function?.arguments) open.args += call.function.arguments
            calls.set(call.index, open)
          }
          if (choice.finish_reason) finish = FINISH[choice.finish_reason] ?? 'stop'
        }
        // Check before the next chunk: after interruptGenerate(), WebLLM can wait for a token.
        if (signal?.aborted) throw abortError()
      }
      if (signal?.aborted) throw abortError()
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) throw abortError()
      yield { type: 'error', message: error instanceof Error ? error.message : String(error) }
      yield { type: 'finish', reason: 'error' }
      return
    } finally {
      signal?.removeEventListener('abort', onAbort)
    }
    const ended = scanner?.end() ?? { text: '', calls: [] }
    if (ended.text) yield { type: 'text-delta', text: ended.text }
    for (const call of calls.values()) {
      const args = repair ? repairArguments(call.args) : strictArguments(call.args)
      if (!args) {
        yield {
          type: 'error',
          message: `The model gave arguments for ${call.name} that are not a JSON object.`,
        }
        yield { type: 'finish', reason: 'error' }
        return
      }
      yield {
        type: 'tool-call',
        id: call.id || newToolCallId(),
        name: call.name,
        arguments: args,
      }
    }
    for (const call of ended.calls) yield { type: 'tool-call', id: newToolCallId(), ...call }
    const count = calls.size + ended.calls.length
    yield { type: 'finish', reason: count > 0 ? 'tool-use' : (finish ?? 'stop') }
  }
}
