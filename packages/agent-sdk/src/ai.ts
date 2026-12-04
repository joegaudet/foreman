// A Foreman agent on a Vercel AI SDK agent (ADR 0044), for example a `ToolLoopAgent`. The agent
// has its own model and tools, and runs its own tool loop. The adapter sends the history as
// model messages and reads the full stream: text, each tool call and its result, the usage of
// each step, and the errors.
import type {
  AssistantModelMessage,
  ModelMessage,
  TextStreamPart,
  ToolModelMessage,
  ToolSet,
  UserModelMessage,
} from 'ai'
import type { ProviderMessage } from '@foreman-ts/protocol'
import { runAgentTurn } from '@foreman-ts/core'
import type {
  Agent,
  AgentEvent,
  AgentTurn,
  RunOptions,
  TurnInput,
  TurnResult,
} from '@foreman-ts/core'
import { isRecord, toJson, toJsonObject, toolNames } from './shared'

/** The part of an AI SDK agent that the adapter uses: `stream` with messages. */
export interface AiSdkStreamingAgent {
  stream(options: {
    messages: ModelMessage[]
    abortSignal?: AbortSignal
  }): PromiseLike<{ fullStream: AsyncIterable<TextStreamPart<ToolSet>> }>
}

export interface AiSdkAgentConfig {
  name: string
  /** The AI SDK agent, as a `ToolLoopAgent`. */
  agent: AiSdkStreamingAgent
}

/** The Foreman history as AI SDK model messages. Image parts are files. */
export function toModelMessages(history: readonly ProviderMessage[]): ModelMessage[] {
  const names = toolNames(history)
  const messages: ModelMessage[] = []
  for (const message of history) {
    if (message.role === 'assistant') {
      const content: Exclude<AssistantModelMessage['content'], string> = []
      for (const part of message.content) {
        if (part.type === 'text') content.push({ type: 'text', text: part.text })
        if (part.type === 'tool-call')
          content.push({
            type: 'tool-call',
            toolCallId: part.id,
            toolName: part.name,
            input: part.arguments,
          })
      }
      messages.push({ role: 'assistant', content })
      continue
    }
    const results: ToolModelMessage['content'] = []
    const content: Exclude<UserModelMessage['content'], string> = []
    for (const part of message.content) {
      if (part.type === 'tool-result')
        results.push({
          type: 'tool-result',
          toolCallId: part.id,
          toolName: names.get(part.id) ?? 'unknown',
          output: part.isError
            ? { type: 'error-text', value: part.result }
            : { type: 'text', value: part.result },
        })
      if (part.type === 'text') content.push({ type: 'text', text: part.text })
      if (part.type === 'image')
        content.push({ type: 'file', data: part.data, mediaType: part.mediaType })
    }
    if (results.length > 0) messages.push({ role: 'tool', content: results })
    if (content.length > 0) messages.push({ role: 'user', content })
  }
  return messages
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** A Foreman agent on an AI SDK agent. */
export class AiSdkAgent implements Agent {
  readonly name: string
  readonly config: AiSdkAgentConfig

  constructor(config: AiSdkAgentConfig) {
    this.name = config.name
    this.config = config
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const agent = this.config.agent
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const result = await agent.stream({
        messages: toModelMessages(input.history),
        abortSignal: turn.signal,
      })
      for await (const part of result.fullStream) {
        switch (part.type) {
          case 'text-delta':
            yield* turn.text(part.text)
            break
          case 'tool-call':
            yield* turn.toolCall(
              part.toolCallId,
              part.toolName,
              isRecord(part.input) ? toJsonObject(part.input) : {},
            )
            break
          case 'tool-result':
            yield* turn.toolResult(part.toolCallId, { ok: true, value: toJson(part.output) })
            break
          case 'tool-error':
            yield* turn.toolResult(part.toolCallId, { ok: false, error: errorText(part.error) })
            break
          case 'tool-output-denied':
            yield* turn.toolResult(part.toolCallId, { ok: false, error: 'The call was denied.' })
            break
          case 'finish-step': {
            const usage = part.usage
            yield* turn.usage({
              inputTokens: usage.inputTokens ?? 0,
              outputTokens: usage.outputTokens ?? 0,
              cacheReadTokens: usage.inputTokenDetails?.cacheReadTokens ?? 0,
              cacheWriteTokens: usage.inputTokenDetails?.cacheWriteTokens ?? 0,
            })
            break
          }
          case 'error':
            throw new Error(errorText(part.error))
        }
      }
    })
  }
}
