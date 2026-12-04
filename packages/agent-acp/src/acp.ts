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
import type { AgentProcess, CommandConfig } from './process'
import { startProcess, webStreams } from './process'
import { lastUserText, promptOf } from './prompt'
import { AsyncQueue } from './queue'

export interface AcpAgentConfig extends CommandConfig {
  name: string
  /** The MCP servers to give to the session of the agent. */
  mcpServers?: McpServer[]
  /** The time to wait for the agent to stop after `session/cancel`. The default is 2000 ms. */
  cancelGraceMs?: number
  /**
   * Keep the process and the session open between turns (ADR 0153). The default is false: each
   * turn starts a new process. With true, make one `AcpAgent` for each Foreman session, and call
   * `close()` when that session ends, so two sessions never share one agent session.
   */
  keepSession?: boolean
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

/** The open process and session of an agent (ADR 0153). */
interface Live {
  child: AgentProcess
  connection: ReturnType<ReturnType<typeof client>['connect']>
  sessionId: string
  state: LiveState
}

interface LiveState {
  /** The queue of the turn that runs, or null between turns. */
  queue: AsyncQueue<Item> | null
  closed: boolean
}

/** Stops the process of a session. */
function closeLive(live: Live, graceMs = 0) {
  if (live.state.closed) return
  live.state.closed = true
  live.child.child.stdin.end()
  const timer = setTimeout(() => live.child.kill(), graceMs)
  void live.child.exited.then(() => clearTimeout(timer))
}

/** Starts the process, then `initialize` and `session/new`. */
async function openLive(config: AcpAgentConfig, signal: AbortSignal): Promise<Live> {
  const { process: child, started } = startProcess(config)
  const state: LiveState = { queue: null, closed: false }
  const app = client({ name: 'foreman' })
    .onNotification(methods.client.session.update, ({ params }) => {
      state.queue?.push({ kind: 'update', update: params.update })
    })
    .onRequest(
      methods.client.session.requestPermission,
      ({ params }) =>
        new Promise<RequestPermissionResponse>(answer => {
          if (state.queue) state.queue.push({ kind: 'permission', request: params, answer })
          else answer({ outcome: { outcome: 'cancelled' } })
        }),
    )
  const streams = webStreams(child.child)
  const live: Live = {
    child,
    connection: app.connect(ndJsonStream(streams.input, streams.output)),
    sessionId: '',
    state,
  }
  void child.exited.then(code => {
    state.closed = true
    state.queue?.push({
      kind: 'error',
      error: new Error(
        `The agent process stopped with the code ${code}${child.stderrTail() ? `: ${child.stderrTail()}` : ''}`,
      ),
    })
  })
  try {
    await started
    await live.connection.agent.request(methods.agent.initialize, {
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: {},
      clientInfo: { name: 'foreman', version: '0.0.0' },
    })
    const session = await live.connection.agent.request(methods.agent.session.new, {
      cwd: config.cwd ?? process.cwd(),
      mcpServers: config.mcpServers ?? [],
    })
    live.sessionId = session.sessionId
  } catch (error) {
    closeLive(live)
    throw error
  }
  if (signal.aborted) closeLive(live)
  return live
}

/**
 * A Foreman agent on a CLI agent over ACP. By default each turn starts the process and stops it
 * after the turn. With `keepSession`, the process and its session stay open between turns;
 * `close()`, a stopped turn or an error stops them. One agent has one session and runs one turn
 * at a time.
 */
export class AcpAgent implements Agent {
  readonly name: string
  readonly config: AcpAgentConfig
  #live: Live | null = null

  constructor(config: AcpAgentConfig) {
    this.name = config.name
    this.config = config
  }

  /** With `keepSession`, a host keeps one agent for each Foreman session (ADR 0195). */
  get perSession(): boolean {
    return this.config.keepSession === true
  }

  /** Stops the process and its session. The next turn starts a new one. */
  close(): void {
    const live = this.#live
    this.#live = null
    if (live) closeLive(live, this.config.cancelGraceMs ?? 2000)
  }

  run(input: TurnInput, options: RunOptions = {}): AsyncGenerator<AgentEvent, TurnResult> {
    const config = this.config
    const take = () => {
      const live = this.#live
      return live && !live.state.closed ? live : null
    }
    const keep = (live: Live | null) => (this.#live = live)
    return runAgentTurn(input, options, {}, async function* (turn: AgentTurn) {
      const open = take()
      const live = open ?? (await openLive(config, turn.signal))
      keep(live)
      const queue = new AsyncQueue<Item>()
      live.state.queue = queue
      const stop = () => {
        keep(null)
        // Close stdin after the cancel is written, then kill after the grace time.
        void live.connection.agent
          .notify(methods.agent.session.cancel, { sessionId: live.sessionId })
          .catch(() => undefined)
          .finally(() => closeLive(live, config.cancelGraceMs ?? 2000))
      }
      turn.signal.addEventListener('abort', stop, { once: true })
      let ok = false
      try {
        // A new session gets the earlier messages as a transcript; an open one has them.
        live.connection.agent
          .request(methods.agent.session.prompt, {
            sessionId: live.sessionId,
            prompt: [
              { type: 'text', text: open ? lastUserText(input.history) : promptOf(input.history) },
            ],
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
            ok = true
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
        turn.signal.removeEventListener('abort', stop)
        live.state.queue = null
        // An error can leave the session in a bad state: the next turn starts a new one.
        if (!turn.signal.aborted && (!ok || !config.keepSession)) {
          keep(null)
          closeLive(live)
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
