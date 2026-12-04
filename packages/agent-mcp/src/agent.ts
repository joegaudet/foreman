// A remote agent over MCP (ADR 0151): `McpAgent` is a Foreman `Agent` that calls the agent tool
// of an MCP server, for example a Foreman agent that `agentMcpServer` serves. The prompt and
// the earlier text messages go as the arguments of the tool. The progress notifications give
// the text while the remote turn runs. An elicitation of the server for a tool call is a
// Foreman approval; another elicitation (a form) goes to the `elicit` function of the config.
import type { ElicitResult } from '@modelcontextprotocol/sdk/types.js'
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
import type { McpClient, McpClientOptions, McpElicitHandler, McpElicitation } from './client'
import { AsyncQueue } from './queue'

/** The `_meta` key of an approval elicitation: the tool call that the person approves. */
export const TOOL_CALL_META = 'foreman/tool-call'

export interface McpAgentConfig {
  name: string
  /** The name of the agent tool of the server. */
  tool: string
  /** Connects to the server, with the client options of the agent (its elicit handler). */
  connect(options: McpClientOptions): Promise<McpClient>
  /**
   * Answers a form elicitation of the server. Without it, a form elicitation is a form step of
   * the turn (the `form` function of the run, ADR 0158), or the agent declines it.
   */
  elicit?: McpElicitHandler
}

type Item =
  | { kind: 'text'; text: string }
  | { kind: 'elicit'; request: McpElicitation; answer: (result: ElicitResult) => void }
  | { kind: 'end'; ok: boolean; text: string }
  | { kind: 'error'; error: unknown }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const textOf = (message: ProviderMessage) =>
  message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** The arguments of the agent tool: the last user text, and the earlier text messages. */
export function agentToolArguments(history: readonly ProviderMessage[]): JsonObject {
  const messages = history
    .map(message => ({ role: message.role, text: textOf(message) }))
    .filter(message => message.text !== '')
  const last = messages.map(message => message.role).lastIndexOf('user')
  return {
    prompt: last === -1 ? '' : messages[last].text,
    history: messages.slice(0, Math.max(last, 0)),
  }
}

/** The values of a form, in the types that an elicitation answer takes. */
function contentOf(values: JsonObject): ElicitResult['content'] {
  const content: NonNullable<ElicitResult['content']> = {}
  for (const [key, value] of Object.entries(values))
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
      content[key] = value
    else if (Array.isArray(value) && value.every(item => typeof item === 'string'))
      content[key] = value
  return content
}

/** The tool call of an approval elicitation, or null for another elicitation. */
function toolCallOf(
  request: McpElicitation,
): { id: string; name: string; arguments: JsonObject } | null {
  const call: unknown = request._meta?.[TOOL_CALL_META]
  if (!isRecord(call) || typeof call.id !== 'string' || typeof call.name !== 'string') return null
  return {
    id: call.id,
    name: call.name,
    arguments: isRecord(call.arguments) ? (call.arguments as JsonObject) : {},
  }
}

/** A Foreman agent on the agent tool of an MCP server. */
export class McpAgent implements Agent {
  readonly name: string
  readonly config: McpAgentConfig
  #client: Promise<McpClient> | null = null
  /** The queue of the turn that runs. Shortcut: one turn at a time gets the elicitations. */
  #active: AsyncQueue<Item> | null = null

  constructor(config: McpAgentConfig) {
    this.name = config.name
    this.config = config
  }

  /** The client. The first call connects. */
  client(): Promise<McpClient> {
    if (this.#client) return this.#client
    const made = this.config.connect({ elicit: request => this.#elicit(request) })
    this.#client = made
    made.catch(() => {
      if (this.#client === made) this.#client = null
    })
    return made
  }

  /** Closes the connection. The next turn connects again. */
  async close(): Promise<void> {
    const client = this.#client
    this.#client = null
    if (client) await (await client).close()
  }

  #elicit(request: McpElicitation): Promise<ElicitResult> {
    const queue = this.#active
    if (!queue) return Promise.resolve({ action: 'decline' })
    return new Promise(answer => queue.push({ kind: 'elicit', request, answer }))
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    const getClient = () => this.client()
    const setActive = (queue: AsyncQueue<Item> | null) => (this.#active = queue)
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const client = await getClient()
      const queue = new AsyncQueue<Item>()
      setActive(queue)
      let streamed = false
      let forms = 0
      client
        .callTool(config.tool, agentToolArguments(input.history), {
          signal: turn.signal,
          onProgress: text => queue.push({ kind: 'text', text }),
        })
        .then(
          result => queue.push({ kind: 'end', ok: result.ok, text: result.text }),
          (error: unknown) => queue.push({ kind: 'error', error }),
        )
      try {
        for (;;) {
          const item = await queue.next()
          if (item.kind === 'error') throw new Error(errorText(item.error))
          if (item.kind === 'end') {
            if (!item.ok) throw new Error(item.text || 'The remote agent failed.')
            if (!streamed) yield* turn.text(item.text)
            return
          }
          if (item.kind === 'text') {
            streamed = true
            yield* turn.text(item.text)
            continue
          }
          const call = toolCallOf(item.request)
          if (!call) {
            if (config.elicit) item.answer(await config.elicit(item.request, turn.signal))
            else if (item.request.mode !== 'url' && options.form) {
              forms += 1
              const filled = yield* turn.askForm(
                `${input.turnId}-form-${forms}`,
                item.request.message,
                item.request.requestedSchema as JsonObject,
              )
              item.answer(
                filled.submitted
                  ? { action: 'accept', content: contentOf(filled.values) }
                  : { action: 'decline' },
              )
            } else item.answer({ action: 'decline' })
            continue
          }
          if (!turn.hasCall(call.id))
            yield* turn.toolCall(call.id, call.name, call.arguments, { defer: true })
          const approved = yield* turn.approveCall(call.id)
          // The remote agent runs the call and keeps its result.
          if (approved)
            yield* turn.toolResult(call.id, {
              ok: true,
              value: 'The person approved the call. The remote agent runs it.',
            })
          item.answer({ action: approved ? 'accept' : 'decline' })
        }
      } finally {
        setActive(null)
      }
    })
  }
}
