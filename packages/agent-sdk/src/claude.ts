// A Foreman agent on the Claude Agent SDK (ADR 0044). The SDK runs Claude Code: it has its own
// tools and its own permission rules (`options.permissionMode`, `options.canUseTool`). The
// adapter gives the turn the text, each tool call and its result, the usage and the cost.
// Subagent messages (with a `parent_tool_use_id`) are not part of the turn.
import type { Options, SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { runAgentTurn } from '@foreman-ts/core'
import type {
  Agent,
  AgentEvent,
  AgentTurn,
  RunOptions,
  TurnInput,
  TurnResult,
} from '@foreman-ts/core'
import { isRecord, promptOf, resultText, toJsonObject } from './shared'

/** The `query` function of @anthropic-ai/claude-agent-sdk. */
export type ClaudeQuery = (params: {
  prompt: string
  options?: Options
}) => AsyncIterable<SDKMessage>

export interface ClaudeAgentConfig {
  name: string
  /** The `query` function. The default loads it from @anthropic-ai/claude-agent-sdk. */
  query?: ClaudeQuery
  /** The options of each query: model, system prompt, tools, permissions, working folder. */
  options?: Options
}

async function loadQuery(): Promise<ClaudeQuery> {
  const sdk = await import('@anthropic-ai/claude-agent-sdk')
  return sdk.query
}

/** The token counts of a result. The input has the cache reads and the cache writes in it. */
function usageOf(usage: unknown) {
  if (!isRecord(usage)) return null
  const count = (key: string) => (typeof usage[key] === 'number' ? usage[key] : 0)
  const read = count('cache_read_input_tokens')
  const write = count('cache_creation_input_tokens')
  return {
    inputTokens: count('input_tokens') + read + write,
    outputTokens: count('output_tokens'),
    cacheReadTokens: read,
    cacheWriteTokens: write,
  }
}

/** A Foreman agent on the Claude Agent SDK. */
export class ClaudeAgent implements Agent {
  readonly name: string
  readonly config: ClaudeAgentConfig

  constructor(config: ClaudeAgentConfig) {
    this.name = config.name
    this.config = config
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const query = config.query ?? (await loadQuery())
      const abortController = new AbortController()
      const onAbort = () => abortController.abort()
      turn.signal.addEventListener('abort', onAbort, { once: true })
      /** The ids of the messages that came as stream events. */
      const streamed = new Set<string>()
      let current: string | null = null
      try {
        const messages = query({
          prompt: promptOf(input.history),
          options: { ...config.options, abortController, includePartialMessages: true },
        })
        for await (const message of messages) {
          if ('parent_tool_use_id' in message && message.parent_tool_use_id) continue
          switch (message.type) {
            case 'stream_event': {
              const event = message.event
              if (event.type === 'message_start') current = event.message.id
              if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
                if (current !== null) streamed.add(current)
                yield* turn.text(event.delta.text)
              }
              break
            }
            case 'assistant': {
              const id = message.message.id
              for (const block of message.message.content) {
                if (block.type === 'text' && !streamed.has(id)) yield* turn.text(block.text)
                if (block.type === 'tool_use')
                  yield* turn.toolCall(
                    block.id,
                    block.name,
                    isRecord(block.input) ? toJsonObject(block.input) : {},
                  )
              }
              break
            }
            case 'user': {
              const content = message.message.content
              if (typeof content === 'string') break
              for (const block of content)
                if (block.type === 'tool_result') {
                  const text = resultText(block.content)
                  yield* turn.toolResult(
                    block.tool_use_id,
                    block.is_error ? { ok: false, error: text } : { ok: true, value: text },
                  )
                }
              break
            }
            case 'result': {
              const usage = usageOf(message.usage)
              if (usage) yield* turn.usage(usage, message.total_cost_usd)
              if (message.subtype !== 'success' || message.is_error) {
                const errors = 'errors' in message ? message.errors : []
                throw new Error(
                  errors.length > 0
                    ? errors.join(' ')
                    : `The Claude agent stopped: ${message.subtype}.`,
                )
              }
              break
            }
          }
        }
      } finally {
        turn.signal.removeEventListener('abort', onAbort)
      }
    })
  }
}
