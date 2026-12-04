// The session runtime: the machines of each session, turn and tool call (ADR 0003), the run of
// an agent turn, the tool router and the approvals. The server is the authority: each machine
// event changes the machine here, then goes to the clients over the Dovetail bridge.
//
// The run of the model is a seam (ADR 0027): `runTurn` gets a `TurnRun` and streams text and
// calls tools through it. `@foreman-ts/core` fills the seam with its turn runner; tests fill it
// with FakeProvider.
import { SessionMachine, ToolCallMachine, TurnMachine } from '@foreman-ts/machines'
import { SESSION_STATES, TOOL_CALL_STATES, TURN_STATES } from '@foreman-ts/protocol'
import type {
  HumanKind,
  JsonObject,
  JsonValue,
  SessionEventName,
  SessionState,
  ToolCallEventName,
  ToolCallState,
  TurnEventName,
  TurnState,
  Usage,
} from '@foreman-ts/protocol'
import { ResourceError } from '@foreman-ts/registry'
import type { AnyRecord, RecordOf, Registry, Resources } from '@foreman-ts/registry'
import type { ClientToolResult, DovetailBridge } from './bridge'
import { callWebhook } from './webhook'
import type { WebhookFetch } from './webhook'
import type { Vault } from './vault'

/** The machine, the id and the event of a machine event. */
type MachineTarget =
  | { machine: 'session'; id: string; event: SessionEventName }
  | { machine: 'turn'; id: string; event: TurnEventName }
  | { machine: 'tool-call'; id: string; event: ToolCallEventName }

/** A tool call of the model. */
export interface ToolCallRequest {
  name: string
  arguments: JsonObject
}

/** The result of a tool call, for the model. */
export type ToolOutcome =
  | { toolCall: string; ok: true; result: JsonValue }
  | { toolCall: string; ok: false; error: string; denied?: boolean }

/** What the run of an agent turn can read and do. */
export interface TurnRun {
  session: RecordOf<'session'>
  turn: RecordOf<'turn'>
  /** The agent of the turn, from the registry. */
  agent: RecordOf<'agent'>
  /** The messages of the earlier turns of the session, the oldest first. */
  history: RecordOf<'message'>[]
  /** The tools of the agent (all the tools of the registry when the agent names none). */
  tools: RecordOf<'tool'>[]
  /** Aborts when a client stops the turn. */
  signal: AbortSignal
  /** Streams text into the assistant message of the turn. */
  text(delta: string): Promise<void>
  /** Runs a tool with its approval policy, where the tool runs (ADR 0008). */
  callTool(call: ToolCallRequest): Promise<ToolOutcome>
  /** Adds the token counts and the cost of one model request to the turn. */
  addUsage(usage: Partial<Usage>, costUsd?: number): Promise<void>
}

/** Runs one agent turn. It resolves when the agent is done, and throws when the turn fails. */
export type RunTurn = (run: TurnRun) => Promise<void>

/** The context of a tool that runs in the server process. */
export interface ServerToolContext {
  session: string
  turn: string
  toolCall: string
  signal: AbortSignal
}

/** A tool handler in the server process. */
export type ServerTool = (
  args: JsonObject,
  context: ServerToolContext,
) => JsonValue | Promise<JsonValue>

/** The settings of webhook tools. */
export interface WebhookSettings {
  /** The hosts that a webhook tool can call (ADR 0009). */
  allow: readonly string[]
  allowHttp?: boolean
  fetch?: WebhookFetch
  /** The credential reference of the HMAC secret, as `vault:webhook-secret`. */
  secretRef: string
  timeoutMs?: number
}

export interface RuntimeOptions {
  registry: Registry
  bridge: DovetailBridge
  runTurn?: RunTurn
  tools?: Record<string, ServerTool>
  vault?: Vault
  webhooks?: WebhookSettings
  /** The wait for a client tool result. Default 60000 ms. */
  clientToolTimeoutMs?: number
  onError?(error: unknown): void
}

interface Live {
  session: SessionMachine
  turns: Map<string, { machine: TurnMachine; abort: AbortController; done: Promise<void> }>
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export class SessionRuntime {
  readonly #options: RuntimeOptions
  readonly #resources: Resources
  readonly #live = new Map<string, Live>()
  readonly #approvals = new Map<string, (approved: boolean, reason?: string) => void>()

  constructor(options: RuntimeOptions) {
    this.#options = options
    this.#resources = options.registry.resources
  }

  /** The machine of a session. A session that this process did not open starts idle. */
  #liveOf(sessionId: string): Live {
    let live = this.#live.get(sessionId)
    if (live === undefined) {
      live = { session: new SessionMachine(), turns: new Map() }
      this.#live.set(sessionId, live)
    }
    return live
  }

  /** The session machine of a session, for a check of its state. */
  machineOf(sessionId: string): SessionMachine {
    return this.#liveOf(sessionId).session
  }

  /** Starts the machine of a new session in its mode. */
  async opened(session: RecordOf<'session'>): Promise<void> {
    const live = this.#liveOf(session.id)
    if (session.attributes.mode !== live.session.mode)
      await this.#sessionEvent(session.id, 'setMode', [session.attributes.mode])
  }

  /** Changes the mode of a session. Only an idle session can change its mode. */
  async changeMode(sessionId: string, mode: RecordOf<'session'>['attributes']['mode']) {
    const machine = this.#liveOf(sessionId).session
    if (machine.mode === mode) return
    if (!machine.can.setMode)
      throw new ResourceError(
        'invalid',
        'The mode can change only when the session is idle.',
        '/data/attributes/mode',
      )
    await this.#sessionEvent(sessionId, 'setMode', [mode])
  }

  /** Stops the runs of a session and forgets its machines. */
  async closed(sessionId: string): Promise<void> {
    const live = this.#live.get(sessionId)
    if (live === undefined) return
    for (const turn of live.turns.values()) turn.abort.abort()
    await Promise.allSettled([...live.turns.values()].map(turn => turn.done))
    this.#live.delete(sessionId)
  }

  /** Stops the agent turns of a session (the `stop` event). */
  async stop(sessionId: string): Promise<void> {
    const live = this.#liveOf(sessionId)
    for (const turn of live.turns.values()) turn.abort.abort()
    await Promise.allSettled([...live.turns.values()].map(turn => turn.done))
  }

  /**
   * Starts an agent turn: the session machine gives the turn to the agent, then the run goes
   * on in the background. The promise of the run is in `settled(turnId)`.
   */
  async startAgentTurn(turn: RecordOf<'turn'>, sessionId: string): Promise<void> {
    const live = this.#liveOf(sessionId)
    const agent = await this.#options.registry.get('agent', turn.attributes.authorId)
    if (agent === null)
      throw new ResourceError(
        'invalid',
        `No agent has the id ${turn.attributes.authorId}.`,
        '/data/attributes/authorId',
      )
    if (!live.session.can.submit)
      throw new ResourceError('conflict', 'The session is not ready for an agent turn.')
    await this.#sessionEvent(sessionId, 'submit', [[agent.id]])
    const machine = new TurnMachine()
    const abort = new AbortController()
    const entry = { machine, abort, done: Promise.resolve() }
    live.turns.set(turn.id, entry)
    entry.done = this.#run(sessionId, turn, agent, machine, abort.signal).finally(() =>
      live.turns.delete(turn.id),
    )
  }

  /** The promise of the run of a turn, or a resolved promise when no run goes on. */
  settled(turnId: string): Promise<void> {
    for (const live of this.#live.values()) {
      const entry = live.turns.get(turnId)
      if (entry !== undefined) return entry.done
    }
    return Promise.resolve()
  }

  /** Answers an approval: true approves the tool call, false denies it. */
  async answer(approval: RecordOf<'approval'>, answer: JsonValue): Promise<RecordOf<'approval'>> {
    if (approval.attributes.state !== 'pending')
      throw new ResourceError('invalid', 'The approval has an answer.', '/data/attributes/answer')
    const approved = answer === true || answer === 'approve' || answer === 'approved'
    const resolve = this.#approvals.get(approval.id)
    const answered = await this.#resources.patch('approval', approval.id, {
      answer,
      state: 'answered',
    })
    const turnId = approval.relationships?.turn?.data?.id
    const turn = turnId === undefined ? null : await this.#resources.get('turn', turnId)
    const sessionId = turn?.relationships?.session?.data?.id
    if (sessionId !== undefined) this.#publish(answered, sessionId)
    if (resolve !== undefined) {
      this.#approvals.delete(approval.id)
      resolve(approved, approved ? undefined : 'The user denied the tool call.')
    }
    return answered
  }

  async #run(
    sessionId: string,
    turn: RecordOf<'turn'>,
    agent: RecordOf<'agent'>,
    machine: TurnMachine,
    signal: AbortSignal,
  ): Promise<void> {
    const turnEvent = (event: TurnEventName, args: JsonValue[] = []) =>
      this.#machineEvent(sessionId, { machine: 'turn', id: turn.id, event }, machine, args)
    let assistant: RecordOf<'message'> | null = null
    let text = ''
    try {
      await turnEvent('stream')
      const runTurn = this.#options.runTurn
      if (runTurn === undefined) throw new Error('The server has no turn runner.')
      const session = await this.#resources.find('session', sessionId)
      const run: TurnRun = {
        session,
        turn,
        agent,
        history: await this.#history(sessionId, turn.id),
        tools: await this.#toolsOf(agent),
        signal,
        text: async delta => {
          if (signal.aborted) return
          if (assistant === null) {
            assistant = await this.#resources.insert('message', {
              attributes: { role: 'assistant', parts: [] },
              relationships: { turn: { data: { type: 'turn', id: turn.id } } },
            })
            this.#publish(assistant, sessionId)
          }
          text += delta
          this.#options.bridge.emit(sessionId, {
            type: 'token.delta',
            turn: turn.id,
            message: assistant.id,
            text: delta,
          })
        },
        callTool: call => this.#callTool(sessionId, turn.id, machine, call, signal),
        addUsage: async (usage, costUsd = 0) => {
          const current = await this.#resources.find('turn', turn.id)
          const before = current.attributes.usage
          const changed = await this.#resources.patch('turn', turn.id, {
            usage: {
              inputTokens: before.inputTokens + (usage.inputTokens ?? 0),
              outputTokens: before.outputTokens + (usage.outputTokens ?? 0),
              cacheReadTokens: before.cacheReadTokens + (usage.cacheReadTokens ?? 0),
              cacheWriteTokens: before.cacheWriteTokens + (usage.cacheWriteTokens ?? 0),
            },
            costUsd: current.attributes.costUsd + costUsd,
          })
          this.#publish(changed, sessionId)
        },
      }
      await runTurn(run)
      if (signal.aborted) throw new Cancelled()
      await this.#finishMessage(sessionId, assistant, text)
      await turnEvent('finish')
      await this.#sessionEvent(sessionId, 'agentDone', [])
      this.#options.bridge.emit(sessionId, {
        type: 'notification',
        kind: 'run-done',
        title: `${agent.attributes.name} is done.`,
        turn: turn.id,
      })
    } catch (error) {
      await this.#finishMessage(sessionId, assistant, text)
      if (signal.aborted || error instanceof Cancelled) {
        await turnEvent('cancel')
        if (this.#liveOf(sessionId).session.can.stopAgents)
          await this.#sessionEvent(sessionId, 'stop', [])
        return
      }
      this.#options.onError?.(error)
      await turnEvent('fail', [message(error)])
      await this.#sessionEvent(sessionId, 'agentDone', [])
      this.#options.bridge.emit(sessionId, {
        type: 'notification',
        kind: 'error',
        title: `The turn of ${agent.attributes.name} failed.`,
        turn: turn.id,
      })
    }
  }

  async #finishMessage(sessionId: string, assistant: RecordOf<'message'> | null, text: string) {
    if (assistant === null) return
    const changed = await this.#resources.patch('message', assistant.id, {
      parts: text === '' ? [] : [{ type: 'text', text }],
    })
    this.#publish(changed, sessionId)
  }

  /** The messages of the turns before `turnId`, the oldest first. */
  async #history(sessionId: string, turnId: string): Promise<RecordOf<'message'>[]> {
    const turns = (await this.#resources.list('turn', { session: sessionId })).filter(
      turn => turn.id !== turnId,
    )
    turns.sort((a, b) => a.attributes.createdAt.localeCompare(b.attributes.createdAt))
    const history: RecordOf<'message'>[] = []
    for (const turn of turns) {
      const messages = await this.#resources.list('message', { turn: turn.id })
      messages.sort((a, b) => a.attributes.createdAt.localeCompare(b.attributes.createdAt))
      history.push(...messages)
    }
    return history
  }

  async #toolsOf(agent: RecordOf<'agent'>): Promise<RecordOf<'tool'>[]> {
    const tools = await this.#options.registry.list('tool')
    const named = agent.relationships?.tools?.data.map(ref => ref.id)
    return named === undefined || named.length === 0
      ? tools
      : tools.filter(tool => named.includes(tool.id))
  }

  async #callTool(
    sessionId: string,
    turnId: string,
    turnMachine: TurnMachine,
    call: ToolCallRequest,
    signal: AbortSignal,
  ): Promise<ToolOutcome> {
    const tool = await this.#options.registry.findByName('tool', call.name)
    let record = await this.#resources.insert('tool-call', {
      attributes: { name: call.name, arguments: call.arguments },
      relationships: {
        turn: { data: { type: 'turn', id: turnId } },
        tool: { data: tool === null ? null : { type: 'tool', id: tool.id } },
      },
    })
    this.#publish(record, sessionId)
    const id = record.id
    const machine = new ToolCallMachine()
    const callEvent = (event: ToolCallEventName, args: JsonValue[] = []) =>
      this.#machineEvent(sessionId, { machine: 'tool-call', id, event }, machine, args)
    const turnEvent = (event: TurnEventName, args: JsonValue[] = []) =>
      this.#machineEvent(sessionId, { machine: 'turn', id: turnId, event }, turnMachine, args)
    const save = async (attributes: Partial<RecordOf<'tool-call'>['attributes']>) => {
      record = await this.#resources.patch('tool-call', id, attributes)
      this.#publish(record, sessionId)
    }

    await turnEvent('requestTool', [id])
    let outcome: ToolOutcome
    try {
      if (tool === null) {
        await callEvent('deny', [`No tool has the name ${call.name}.`])
        outcome = {
          toolCall: id,
          ok: false,
          error: `No tool has the name ${call.name}.`,
          denied: true,
        }
      } else {
        const policy = tool.attributes.approval
        let approved = policy === 'auto'
        let reason = 'The approval policy of the tool denies it.'
        if (policy === 'ask') {
          await callEvent('requestApproval')
          const answer = await this.#askApproval(sessionId, turnId, id, tool, turnMachine, signal)
          approved = answer.approved
          reason = answer.reason ?? reason
          if (approved) await callEvent('approve')
        } else if (approved) await callEvent('run')
        if (!approved) {
          await callEvent('deny', [reason])
          outcome = { toolCall: id, ok: false, error: reason, denied: true }
        } else {
          const result = await this.#execute(sessionId, turnId, id, tool, call, signal)
          if (result.ok) {
            await callEvent('succeed')
            outcome = { toolCall: id, ok: true, result: result.result }
          } else {
            await callEvent('fail', [result.error.message])
            outcome = { toolCall: id, ok: false, error: result.error.message }
          }
        }
      }
    } catch (error) {
      if (machine.can.cancel) await callEvent('cancel')
      throw error
    }
    await save(
      outcome.ok ? { result: outcome.result, error: null } : { result: null, error: outcome.error },
    )
    if (turnMachine.can.receiveToolResult) await turnEvent('receiveToolResult', [id])
    return outcome
  }

  async #askApproval(
    sessionId: string,
    turnId: string,
    toolCallId: string,
    tool: RecordOf<'tool'>,
    turnMachine: TurnMachine,
    signal: AbortSignal,
  ): Promise<{ approved: boolean; reason?: string }> {
    const kind: HumanKind = 'approval'
    const approval = await this.#resources.insert('approval', {
      attributes: {
        kind,
        prompt: `Run the tool ${tool.attributes.name}?`,
        options: ['approve', 'deny'],
      },
      relationships: {
        turn: { data: { type: 'turn', id: turnId } },
        toolCall: { data: { type: 'tool-call', id: toolCallId } },
      },
    })
    this.#publish(approval, sessionId)
    const answer = new Promise<{ approved: boolean; reason?: string }>((resolve, reject) => {
      const abort = () => {
        this.#approvals.delete(approval.id)
        reject(new Cancelled())
      }
      signal.addEventListener('abort', abort, { once: true })
      this.#approvals.set(approval.id, (approved, reason) => {
        signal.removeEventListener('abort', abort)
        resolve(reason === undefined ? { approved } : { approved, reason })
      })
    })
    await this.#machineEvent(
      sessionId,
      { machine: 'turn', id: turnId, event: 'requestHuman' },
      turnMachine,
      [kind],
    )
    this.#options.bridge.emit(sessionId, {
      type: 'notification',
      kind: 'approval-needed',
      title: `Approve the tool ${tool.attributes.name}?`,
      turn: turnId,
      toolCall: toolCallId,
    })
    const result = await answer
    await this.#machineEvent(
      sessionId,
      { machine: 'turn', id: turnId, event: 'answerHuman' },
      turnMachine,
      [],
    )
    return result
  }

  /** Runs a tool where it runs: the server, a webhook, or a client (ADR 0008). */
  async #execute(
    sessionId: string,
    turnId: string,
    toolCallId: string,
    tool: RecordOf<'tool'>,
    call: ToolCallRequest,
    signal: AbortSignal,
  ): Promise<ClientToolResult> {
    const fail = (text: string): ClientToolResult => ({ ok: false, error: { message: text } })
    try {
      switch (tool.attributes.execution) {
        case 'server': {
          const handler = this.#options.tools?.[tool.attributes.name]
          if (handler === undefined) return fail(`The server has no handler for ${call.name}.`)
          const result = await handler(call.arguments, {
            session: sessionId,
            turn: turnId,
            toolCall: toolCallId,
            signal,
          })
          return { ok: true, result }
        }
        case 'webhook':
          return {
            ok: true,
            result: await this.#webhook(sessionId, turnId, toolCallId, tool, call),
          }
        case 'client':
        case 'bridge':
          return await this.#options.bridge.requestClientTool(
            sessionId,
            { toolCall: toolCallId, turn: turnId, name: call.name, arguments: call.arguments },
            { timeoutMs: this.#options.clientToolTimeoutMs ?? 60_000, signal },
          )
      }
    } catch (error) {
      return fail(message(error))
    }
  }

  async #webhook(
    sessionId: string,
    turnId: string,
    toolCallId: string,
    tool: RecordOf<'tool'>,
    call: ToolCallRequest,
  ): Promise<JsonValue> {
    const settings = this.#options.webhooks
    const url = tool.attributes.webhookUrl
    if (settings === undefined) throw new Error('The server has no webhook settings.')
    if (url === null) throw new Error(`The tool ${call.name} has no webhookUrl.`)
    const secret = await this.#options.vault?.resolve(settings.secretRef)
    if (secret === undefined || secret === null)
      throw new Error('The server has no secret for webhook signatures.')
    const answer = await callWebhook({
      url,
      secret,
      allow: settings.allow,
      ...(settings.allowHttp === undefined ? {} : { allowHttp: settings.allowHttp }),
      ...(settings.fetch === undefined ? {} : { fetch: settings.fetch }),
      ...(settings.timeoutMs === undefined ? {} : { timeoutMs: settings.timeoutMs }),
      body: {
        session: sessionId,
        turn: turnId,
        toolCall: toolCallId,
        name: call.name,
        arguments: call.arguments,
      },
    })
    if (
      typeof answer === 'object' &&
      answer !== null &&
      !Array.isArray(answer) &&
      'result' in answer
    )
      return answer['result'] ?? null
    return answer
  }

  async #sessionEvent(
    sessionId: string,
    event: SessionEventName,
    args: JsonValue[],
  ): Promise<void> {
    const machine = this.#liveOf(sessionId).session
    await this.#machineEvent(sessionId, { machine: 'session', id: sessionId, event }, machine, args)
  }

  /** Sends an event to a machine, keeps the new state, and sends the event to the clients. */
  async #machineEvent(
    sessionId: string,
    target: MachineTarget,
    machine: SessionMachine | TurnMachine | ToolCallMachine,
    args: JsonValue[],
  ): Promise<void> {
    const { id } = target
    machine.send(target.event, ...args)
    const state = machine.state.value
    if (target.machine === 'session') {
      const record = await this.#resources.get('session', id)
      if (record !== null) {
        const changed = await this.#resources.patch('session', id, {
          state: sessionStateOf(state),
          ...(machine instanceof SessionMachine ? { mode: machine.mode } : {}),
        })
        this.#publish(changed, sessionId)
      }
    } else if (target.machine === 'turn') {
      const record = await this.#resources.patch('turn', id, {
        state: turnStateOf(state),
        humanKind: machine instanceof TurnMachine ? machine.humanKind : null,
      })
      this.#publish(record, sessionId)
    } else {
      const record = await this.#resources.patch('tool-call', id, { state: toolCallStateOf(state) })
      this.#publish(record, sessionId)
    }
    this.#options.bridge.emit(sessionId, { type: 'machine', ...target, args })
  }

  /** Sends a changed record of a session to the room of the session. */
  #publish(record: AnyRecord, sessionId: string): void {
    this.#options.bridge.publishRecord(sessionId, record)
  }
}

/** The run of a turn stopped. */
class Cancelled extends Error {
  constructor() {
    super('The turn stopped.')
  }
}

function sessionStateOf(state: string): SessionState {
  const found = SESSION_STATES.find(candidate => candidate === state)
  if (found === undefined) throw new Error(`runtime: unknown session state ${state}`)
  return found
}

function turnStateOf(state: string): TurnState {
  const found = TURN_STATES.find(candidate => candidate === state)
  if (found === undefined) throw new Error(`runtime: unknown turn state ${state}`)
  return found
}

function toolCallStateOf(state: string): ToolCallState {
  const found = TOOL_CALL_STATES.find(candidate => candidate === state)
  if (found === undefined) throw new Error(`runtime: unknown tool-call state ${state}`)
  return found
}
