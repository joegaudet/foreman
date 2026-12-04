// A Foreman agent on the OpenAI Agents SDK (ADR 0044). The SDK agent has its own model, tools
// and handoffs. The adapter runs it with `stream: true` and reads the run events: the text
// deltas of the model, each tool call and its output, and the usage of each model response.
import type { Agent as SdkAgent, AgentInputItem, Runner } from '@openai/agents'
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
import { isRecord, parseArguments, resultText, textOf, toJson, toolNames } from './shared'

/** The part of a `Runner` that the adapter uses. */
export type OpenAIAgentsRunner = Pick<Runner, 'run'>

export interface OpenAIAgentsAgentConfig {
  name: string
  /** The agent of the OpenAI Agents SDK. */
  agent: SdkAgent
  /** The runner. The default is a new `Runner` of @openai/agents. */
  runner?: OpenAIAgentsRunner
}

/** The Foreman history as input items of the OpenAI Agents SDK. */
export function toAgentInputItems(history: readonly ProviderMessage[]): AgentInputItem[] {
  const names = toolNames(history)
  const items: AgentInputItem[] = []
  for (const message of history) {
    const text = textOf(message)
    if (message.role === 'assistant') {
      if (text !== '')
        items.push({
          role: 'assistant',
          status: 'completed',
          content: [{ type: 'output_text', text }],
        })
      for (const part of message.content)
        if (part.type === 'tool-call')
          items.push({
            type: 'function_call',
            callId: part.id,
            name: part.name,
            arguments: JSON.stringify(part.arguments),
            status: 'completed',
          })
      continue
    }
    for (const part of message.content)
      if (part.type === 'tool-result')
        items.push({
          type: 'function_call_result',
          callId: part.id,
          name: names.get(part.id) ?? 'unknown',
          status: part.isError ? 'incomplete' : 'completed',
          output: part.result,
        })
    if (text !== '') items.push({ role: 'user', content: text })
  }
  return items
}

async function defaultRunner(): Promise<OpenAIAgentsRunner> {
  const sdk = await import('@openai/agents')
  return new sdk.Runner()
}

/** A Foreman agent on an agent of the OpenAI Agents SDK. */
export class OpenAIAgentsAgent implements Agent {
  readonly name: string
  readonly config: OpenAIAgentsAgentConfig

  constructor(config: OpenAIAgentsAgentConfig) {
    this.name = config.name
    this.config = config
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const runner = config.runner ?? (await defaultRunner())
      const result = await runner.run(config.agent, toAgentInputItems(input.history), {
        stream: true,
        signal: turn.signal,
      })
      for await (const event of result) {
        if (event.type === 'raw_model_stream_event') {
          const data = event.data
          if (data.type === 'output_text_delta') yield* turn.text(data.delta)
          if (data.type === 'response_done') {
            const usage = data.response.usage
            const details = Array.isArray(usage.inputTokensDetails)
              ? usage.inputTokensDetails[0]
              : usage.inputTokensDetails
            yield* turn.usage({
              inputTokens: usage.inputTokens,
              outputTokens: usage.outputTokens,
              cacheReadTokens:
                typeof details?.cached_tokens === 'number' ? details.cached_tokens : 0,
            })
          }
          continue
        }
        if (event.type !== 'run_item_stream_event') continue
        const item = event.item
        if (event.name === 'tool_called' && item.type === 'tool_call_item') {
          const raw = item.rawItem
          if (raw.type === 'function_call')
            yield* turn.toolCall(raw.callId, raw.name, parseArguments(raw.arguments, raw.name))
        }
        if (event.name === 'tool_output' && item.type === 'tool_call_output_item') {
          const raw = item.rawItem
          if (raw.type === 'function_call_result') {
            const output = item.output
            yield* turn.toolResult(raw.callId, {
              ok: true,
              value:
                typeof output === 'string'
                  ? output
                  : isRecord(output)
                    ? toJson(output)
                    : resultText(output),
            })
          }
        }
      }
      await result.completed
      if (result.error)
        throw result.error instanceof Error ? result.error : new Error(String(result.error))
    })
  }
}
