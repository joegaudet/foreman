// A Foreman agent on a LangGraph graph, through the LangGraph SDK (ADR 0044). The adapter
// starts a run of an assistant with the `messages-tuple` stream mode and reads the messages:
// the AI message chunks give the text, the tool call chunks and the usage; the tool messages
// give the results of the tools that the graph ran. Without a thread, the run is stateless and
// gets the full history. With a thread, the graph keeps the history and gets the new message.
import type { Client } from '@langchain/langgraph-sdk'
import type { JsonObject, ProviderMessage } from '@foreman-ts/protocol'
import { runAgentTurn } from '@foreman-ts/core'
import type {
  Agent,
  AgentEvent,
  AgentTurn,
  RunOptions,
  TurnInput,
  TurnResult,
} from '@foreman-ts/core'
import { isRecord, lastUserText, parseArguments, resultText, textOf, toolNames } from './shared'

/** The part of the LangGraph client that the adapter uses. */
export type LangGraphClient = Pick<Client, 'runs'>

export interface LangGraphAgentConfig {
  name: string
  /** The LangGraph client. Without it, the adapter makes one on `apiUrl`. */
  client?: LangGraphClient
  apiUrl?: string
  apiKey?: string | null
  /** The fetch of the client. The default is the global fetch. */
  fetch?: typeof fetch
  /** The assistant (graph) to run. */
  assistantId: string
  /** The thread of the run. Without it, each run is stateless. */
  threadId?: string | ((input: TurnInput) => string)
}

/** A LangChain message in the dictionary form of the LangGraph API. */
export type LangGraphMessage =
  | { type: 'human'; content: string }
  | {
      type: 'ai'
      content: string
      tool_calls?: { id: string; name: string; args: JsonObject }[]
    }
  | { type: 'tool'; content: string; tool_call_id: string; name: string; status?: 'error' }

/** The Foreman history as LangGraph messages. */
export function toLangGraphMessages(history: readonly ProviderMessage[]): LangGraphMessage[] {
  const names = toolNames(history)
  const messages: LangGraphMessage[] = []
  for (const message of history) {
    const text = textOf(message)
    if (message.role === 'assistant') {
      const calls = message.content.flatMap(part =>
        part.type === 'tool-call' ? [{ id: part.id, name: part.name, args: part.arguments }] : [],
      )
      messages.push({ type: 'ai', content: text, ...(calls.length ? { tool_calls: calls } : {}) })
      continue
    }
    for (const part of message.content)
      if (part.type === 'tool-result')
        messages.push({
          type: 'tool',
          content: part.result,
          tool_call_id: part.id,
          name: names.get(part.id) ?? 'unknown',
          ...(part.isError ? { status: 'error' as const } : {}),
        })
    if (text !== '') messages.push({ type: 'human', content: text })
  }
  return messages
}

async function makeClient(config: LangGraphAgentConfig): Promise<LangGraphClient> {
  const sdk = await import('@langchain/langgraph-sdk')
  return new sdk.Client({
    ...(config.apiUrl === undefined ? {} : { apiUrl: config.apiUrl }),
    ...(config.apiKey === undefined ? {} : { apiKey: config.apiKey }),
    ...(config.fetch ? { callerOptions: { fetch: config.fetch } } : {}),
  })
}

interface OpenCall {
  id: string
  name: string
  args: string
}

/** A Foreman agent on a LangGraph assistant. */
export class LangGraphAgent implements Agent {
  readonly name: string
  readonly config: LangGraphAgentConfig
  #client: LangGraphClient | null

  constructor(config: LangGraphAgentConfig) {
    this.name = config.name
    this.config = config
    this.#client = config.client ?? null
  }

  async #getClient(): Promise<LangGraphClient> {
    this.#client ??= await makeClient(this.config)
    return this.#client
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    const threadId =
      typeof config.threadId === 'function' ? config.threadId(input) : (config.threadId ?? null)
    const messages: LangGraphMessage[] =
      threadId === null
        ? toLangGraphMessages(input.history)
        : [{ type: 'human', content: lastUserText(input.history) }]
    const getClient = () => this.#getClient()
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const client = await getClient()
      const payload = {
        input: { messages },
        streamMode: ['messages-tuple' as const],
        signal: turn.signal,
      }
      const stream =
        threadId === null
          ? client.runs.stream(null, config.assistantId, payload)
          : client.runs.stream(threadId, config.assistantId, payload)
      /** The open tool calls of each AI message, by the index of the call. */
      const open = new Map<string, OpenCall>()
      const flushCalls = (): AgentEvent[] => {
        const events: AgentEvent[] = []
        for (const call of open.values())
          events.push(...turn.toolCall(call.id, call.name, parseArguments(call.args, call.name)))
        open.clear()
        return events
      }
      for await (const part of stream) {
        if (part.event === 'error') {
          const data: unknown = part.data
          throw new Error(
            isRecord(data) && typeof data.message === 'string'
              ? data.message
              : 'The LangGraph run failed.',
          )
        }
        if (part.event !== 'messages') continue
        const data: unknown = part.data
        const message = Array.isArray(data) ? data[0] : null
        if (!isRecord(message)) continue
        if (message.type === 'tool') {
          yield* flushCalls()
          const text = resultText(message.content)
          yield* turn.toolResult(
            String(message.tool_call_id),
            message.status === 'error' ? { ok: false, error: text } : { ok: true, value: text },
          )
          continue
        }
        if (message.type !== 'AIMessageChunk' && message.type !== 'ai') continue
        yield* turn.text(resultText(message.content))
        const chunks = Array.isArray(message.tool_call_chunks) ? message.tool_call_chunks : []
        for (const chunk of chunks) {
          if (!isRecord(chunk)) continue
          const key = `${String(message.id)}:${String(chunk.index ?? chunk.id)}`
          const call = open.get(key) ?? { id: '', name: '', args: '' }
          if (typeof chunk.id === 'string') call.id = chunk.id
          if (typeof chunk.name === 'string') call.name = chunk.name
          if (typeof chunk.args === 'string') call.args += chunk.args
          open.set(key, call)
        }
        if (chunks.length === 0 && Array.isArray(message.tool_calls))
          for (const call of message.tool_calls)
            if (isRecord(call) && typeof call.id === 'string' && typeof call.name === 'string')
              open.set(`${String(message.id)}:${call.id}`, {
                id: call.id,
                name: call.name,
                args: JSON.stringify(call.args ?? {}),
              })
        const usage = message.usage_metadata
        if (isRecord(usage)) {
          const details = isRecord(usage.input_token_details) ? usage.input_token_details : {}
          const count = (value: unknown) => (typeof value === 'number' ? value : 0)
          yield* turn.usage({
            inputTokens: count(usage.input_tokens),
            outputTokens: count(usage.output_tokens),
            cacheReadTokens: count(details.cache_read),
            cacheWriteTokens: count(details.cache_creation),
          })
        }
      }
      yield* flushCalls()
    })
  }
}
