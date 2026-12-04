// A Foreman agent on a CLI agent over ACP (ADR 0045): Claude Code (through an ACP adapter),
// Codex, Gemini CLI and other agents that speak the Agent Client Protocol over stdio. Each turn
// starts the process, makes a session, sends one prompt and reads the session updates. A
// permission request of the agent goes to the `approve` function of the run. Node only.
import { PROTOCOL_VERSION, client, methods, ndJsonStream } from '@agentclientprotocol/sdk'
import type {
  McpServer,
  PromptResponse,
  RequestPermissionRequest,
  RequestPermissionResponse,
  SessionUpdate,
  ToolCallContent,
} from '@agentclientprotocol/sdk'
import { runAgentTurn } from '@foreman-ts/core'
import type {
  Agent,
  AgentEvent,
  AgentTurn,
  RunOptions,
  TurnInput,
  TurnResult,
} from '@foreman-ts/core'
import { toJsonObject } from './json'
import type { CommandConfig } from './process'
import { startProcess, webStreams } from './process'
import { promptOf } from './prompt'
import { AsyncQueue } from './queue'

export interface AcpAgentConfig extends CommandConfig {
  name: string
  /** The MCP servers to give to the session of the agent. */
  mcpServers?: McpServer[]
  /** The time to wait for the agent to stop after `session/cancel`. The default is 2000 ms. */
  cancelGraceMs?: number
}

type Item =
  | { kind: 'update'; update: SessionUpdate }
  | {
      kind: 'permission'
      request: RequestPermissionRequest
      answer: (response: RequestPermissionResponse) => void
    }
  | { kind: 'stop'; response: PromptResponse }
  | { kind: 'error'; error: unknown }

/** The text of the content of a tool call. */
function contentText(content: readonly ToolCallContent[] | null | undefined): string {
  return (content ?? [])
    .map(item => (item.type === 'content' && item.content.type === 'text' ? item.content.text : ''))
    .join('')
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** A Foreman agent on a CLI agent over ACP. */
export class AcpAgent implements Agent {
  readonly name: string
  readonly config: AcpAgentConfig

  constructor(config: AcpAgentConfig) {
    this.name = config.name
    this.config = config
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const { process: child, started } = startProcess(config)
      const queue = new AsyncQueue<Item>()
      const app = client({ name: 'foreman' })
        .onNotification(methods.client.session.update, ({ params }) => {
          queue.push({ kind: 'update', update: params.update })
        })
        .onRequest(
          methods.client.session.requestPermission,
          ({ params }) =>
            new Promise<RequestPermissionResponse>(answer =>
              queue.push({ kind: 'permission', request: params, answer }),
            ),
        )
      let sessionId: string | null = null
      const onAbort = () => {
        const id = sessionId
        if (id !== null)
          void connection.agent
            .notify(methods.agent.session.cancel, { sessionId: id })
            .catch(() => undefined)
        const timer = setTimeout(() => child.kill(), config.cancelGraceMs ?? 2000)
        void child.exited.then(() => clearTimeout(timer))
      }
      const streams = webStreams(child.child)
      const connection = app.connect(ndJsonStream(streams.input, streams.output))
      turn.signal.addEventListener('abort', onAbort, { once: true })
      void child.exited.then(code =>
        queue.push({
          kind: 'error',
          error: new Error(
            `The agent process stopped with the code ${code}${child.stderrTail() ? `: ${child.stderrTail()}` : ''}`,
          ),
        }),
      )
      try {
        await started
        await connection.agent.request(methods.agent.initialize, {
          protocolVersion: PROTOCOL_VERSION,
          clientCapabilities: {},
          clientInfo: { name: 'foreman', version: '0.0.0' },
        })
        const session = await connection.agent.request(methods.agent.session.new, {
          cwd: config.cwd ?? process.cwd(),
          mcpServers: config.mcpServers ?? [],
        })
        sessionId = session.sessionId
        if (turn.signal.aborted) onAbort()
        connection.agent
          .request(methods.agent.session.prompt, {
            sessionId: session.sessionId,
            prompt: [{ type: 'text', text: promptOf(input.history) }],
          })
          .then(
            response => queue.push({ kind: 'stop', response }),
            (error: unknown) => queue.push({ kind: 'error', error }),
          )
        for (;;) {
          const item = await queue.next()
          if (item.kind === 'stop') {
            if (item.response.stopReason === 'refusal')
              throw new Error('The agent refused the prompt.')
            return
          }
          if (item.kind === 'error') throw new Error(errorText(item.error))
          if (item.kind === 'permission') {
            const call = item.request.toolCall
            const name = call.name ?? call.title ?? 'tool'
            if (!turn.hasCall(call.toolCallId))
              yield* turn.toolCall(call.toolCallId, name, toJsonObject(call.rawInput), {
                defer: true,
              })
            const approved = yield* turn.approveCall(call.toolCallId)
            const kinds = approved
              ? ['allow_once', 'allow_always']
              : ['reject_once', 'reject_always']
            const option = item.request.options.find(o => kinds.includes(o.kind))
            item.answer({
              outcome: option
                ? { outcome: 'selected', optionId: option.optionId }
                : { outcome: 'cancelled' },
            })
            continue
          }
          const update = item.update
          switch (update.sessionUpdate) {
            case 'agent_message_chunk':
              if (update.content.type === 'text') yield* turn.text(update.content.text)
              break
            case 'tool_call': {
              yield* turn.toolCall(
                update.toolCallId,
                update.name ?? update.title,
                toJsonObject(update.rawInput),
                { defer: true },
              )
              if (update.status === 'in_progress') yield* turn.startCall(update.toolCallId)
              if (update.status === 'completed' || update.status === 'failed')
                yield* resultOf(
                  turn,
                  update.toolCallId,
                  update.status,
                  update.content,
                  update.rawOutput,
                )
              break
            }
            case 'tool_call_update':
              if (update.status === 'in_progress') yield* turn.startCall(update.toolCallId)
              if (update.status === 'completed' || update.status === 'failed')
                yield* resultOf(
                  turn,
                  update.toolCallId,
                  update.status,
                  update.content,
                  update.rawOutput,
                )
              break
          }
        }
      } finally {
        turn.signal.removeEventListener('abort', onAbort)
        if (!turn.signal.aborted) {
          child.child.stdin.end()
          child.kill()
        }
      }
    })
  }
}

/** The result of a tool call that the agent ran. */
function resultOf(
  turn: AgentTurn,
  id: string,
  status: 'completed' | 'failed',
  content: readonly ToolCallContent[] | null | undefined,
  rawOutput: unknown,
): AgentEvent[] {
  const text =
    contentText(content) ||
    (typeof rawOutput === 'string'
      ? rawOutput
      : rawOutput === undefined
        ? ''
        : JSON.stringify(rawOutput))
  return turn.toolResult(
    id,
    status === 'completed'
      ? { ok: true, value: text }
      : { ok: false, error: text || 'The tool failed.' },
  )
}
