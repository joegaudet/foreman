// The browser-only connection of decision 4 (ADR 0075, ADR 0143, ADR 0183). It runs core
// `Agent`s in the page, and gives the chat the same session events and resources that the Node
// server sends over Dovetail: multi-agent turns, branches (edit and regenerate), every message
// part, approvals and form steps. It keeps no state on a server, so a new page starts a new
// session.
import { storedMessage } from '@foreman-ts/core'
import type { Agent, AgentEvent, ApprovalAnswer, FormAnswer } from '@foreman-ts/core'
import type { ChatAttachment, ChatCommand, ChatConnection, ChatSink } from './connection.ts'
import type { JsonValue, MessagePart, ProviderMessage, TurnMode } from '@foreman-ts/protocol'

export interface LocalConnectionOptions {
  /** The id of the session. */
  session: string
  /** The id of the agent that answers when a command names no agent. */
  agent: string
  /** The id of the user. */
  user: string
  /**
   * Gives the agent `agentId` for a new answer. `text` is the last user text of the path. The
   * connection calls it once for each agent turn.
   */
  agentFor: (text: string, agentId: string) => Agent
  /** The time of the resources and the events. Default: the system clock. */
  clock?: () => Date
}

/** The agent turns of one message, one after the other. */
interface Run {
  abort: AbortController
  done: Promise<void>
}

/** A turn of the page: its parent and its provider messages, for the history of a path. */
interface LocalTurn {
  parent: string | null
  messages: ProviderMessage[]
}

type TurnEnd = 'done' | 'error' | 'cancelled'

const ZERO_USAGE = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

const textOf = (message: ProviderMessage) =>
  message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

/** The same rule as the Node server: these answers approve, each other answer denies. */
const approves = (answer: JsonValue) =>
  answer === true || answer === 'approve' || answer === 'approved'

/** A denial carries the answer as its reason (a name, as `not-now`), or `denied`. */
function approvalOf(answer: JsonValue): ApprovalAnswer {
  if (approves(answer)) return { approved: true }
  return { approved: false, reason: typeof answer === 'string' ? answer : 'denied' }
}

/** A JSON object is the values of a form. Each other answer means that the person did not submit. */
function formOf(answer: JsonValue): FormAnswer {
  return typeof answer === 'object' && answer !== null && !Array.isArray(answer)
    ? { submitted: true, values: answer }
    : { submitted: false }
}

const fileParts = (attachments: readonly ChatAttachment[]): MessagePart[] =>
  attachments.map(({ name, mediaType, url }) => ({ type: 'file', name, mediaType, url }))

/** A `ChatConnection` that runs the agents in the page. */
export class LocalConnection implements ChatConnection {
  readonly #options: LocalConnectionOptions
  readonly #sinks = new Set<ChatSink>()
  /** The open human steps: approvals and forms, by the id of the approval resource. */
  readonly #answers = new Map<string, (answer: JsonValue) => void>()
  readonly #turns = new Map<string, LocalTurn>()
  #seq = 0
  #ids = 0
  #mode: TurnMode = 'strict'
  #lastAnswer = ''
  #run: Run | null = null

  constructor(options: LocalConnectionOptions) {
    this.#options = options
  }

  connect(sink: ChatSink): () => void {
    this.#sinks.add(sink)
    sink.online(true)
    return () => this.#sinks.delete(sink)
  }

  async send(command: ChatCommand): Promise<void> {
    switch (command.type) {
      case 'message':
      case 'edit': {
        this.#idle()
        const files = command.type === 'message' ? fileParts(command.attachments) : []
        const user = this.#userTurn(command.parent, command.text, files)
        this.#submit(user, command.agents, command.mode)
        return
      }
      case 'regenerate':
        this.#idle()
        this.#submit(command.parent, [command.agent])
        return
      case 'mode':
        if (this.#run !== null)
          throw new Error('The mode can change only when the session is idle.')
        this.#setMode(command.mode)
        return
      case 'stop':
        this.#run?.abort.abort()
        return
      case 'answer': {
        const resolve = this.#answers.get(command.approval)
        if (resolve === undefined) throw new Error('This step has no open question.')
        this.#answers.delete(command.approval)
        this.#resource({
          type: 'approval',
          id: command.approval,
          attributes: { state: 'answered', answer: command.answer },
        })
        resolve(command.answer)
        return
      }
      default:
        throw new Error(`The demo cannot do “${command.type}”. The Node server can.`)
    }
  }

  /** Resolves when the agent turns of the current message end. */
  settled(): Promise<void> {
    return this.#run?.done ?? Promise.resolve()
  }

  /** The text of the last answer of an agent. */
  get lastAnswer(): string {
    return this.#lastAnswer
  }

  #idle(): void {
    if (this.#run !== null) throw new Error('The agent holds the turn. Wait or stop it.')
  }

  #id(kind: string): string {
    this.#ids += 1
    return `${kind}-${this.#ids}`
  }

  #now(): string {
    return (this.#options.clock?.() ?? new Date()).toISOString()
  }

  #event(event: Record<string, unknown>): void {
    const full = {
      v: 1,
      session: this.#options.session,
      seq: this.#seq++,
      at: this.#now(),
      ...event,
    }
    for (const sink of this.#sinks) sink.event(full)
  }

  #resource(resource: Record<string, unknown>): void {
    for (const sink of this.#sinks) sink.resource(resource)
  }

  #session(event: string, args: JsonValue[] = []): void {
    this.#event({ type: 'machine', machine: 'session', id: this.#options.session, event, args })
  }

  #setMode(mode: TurnMode): void {
    this.#mode = mode
    this.#session('setMode', [mode])
  }

  #turn(id: string, attributes: Record<string, unknown>): void {
    const parent = this.#turns.get(id)?.parent ?? null
    this.#resource({
      type: 'turn',
      id,
      attributes: { humanKind: null, createdAt: this.#now(), ...attributes },
      relationships: {
        session: { data: { type: 'session', id: this.#options.session } },
        parent: { data: parent === null ? null : { type: 'turn', id: parent } },
      },
    })
  }

  #message(id: string, turn: string, role: string, parts: MessagePart[]): void {
    this.#resource({
      type: 'message',
      id,
      attributes: { role, parts, createdAt: this.#now() },
      relationships: { turn: { data: { type: 'turn', id: turn } } },
    })
  }

  /** The provider messages of the path that ends at `turn`, the oldest first. */
  #history(turn: string | null): ProviderMessage[] {
    let history: ProviderMessage[] = []
    for (let at = turn; at !== null;) {
      const local = this.#turns.get(at)
      if (local === undefined) break
      history = [...local.messages, ...history]
      at = local.parent
    }
    return history
  }

  #userTurn(parent: string | null, text: string, files: MessagePart[]): string {
    const id = this.#id('turn')
    this.#turns.set(id, { parent, messages: [{ role: 'user', content: [{ type: 'text', text }] }] })
    this.#turn(id, {
      state: 'done',
      author: 'user',
      authorId: this.#options.user,
      usage: ZERO_USAGE,
      costUsd: 0,
    })
    this.#message(`${id}-m`, id, 'user', [{ type: 'text', text }, ...files])
    return id
  }

  /** Gives the turn to the agents, in order. Each agent turn has the turn before it as parent. */
  #submit(parent: string | null, agents: readonly string[], mode?: TurnMode): void {
    const queue = agents.length > 0 ? [...agents] : [this.#options.agent]
    if (mode !== undefined && mode !== this.#mode) this.#setMode(mode)
    this.#session('submit', [queue])
    const abort = new AbortController()
    const run: Run = { abort, done: Promise.resolve() }
    this.#run = run
    run.done = this.#runAll(parent, queue, abort.signal).finally(() => {
      this.#run = null
    })
  }

  async #runAll(parent: string | null, queue: string[], signal: AbortSignal): Promise<void> {
    let previous = parent
    for (const agent of queue) {
      const turn = this.#id('turn')
      this.#turns.set(turn, { parent: previous, messages: [] })
      const end = await this.#runAgent(agent, turn, signal)
      if (end === 'cancelled') {
        this.#session('stop')
        return
      }
      this.#session('agentDone')
      this.#event({
        type: 'notification',
        kind: end === 'done' ? 'run-done' : 'error',
        title: end === 'done' ? 'The answer is done.' : 'The turn failed.',
        turn,
      })
      previous = turn
    }
  }

  async #runAgent(agent: string, turn: string, signal: AbortSignal): Promise<TurnEnd> {
    const history = this.#history(this.#turns.get(turn)?.parent ?? null)
    const lastUser = [...history].reverse().find(message => message.role === 'user')
    const usage = { ...ZERO_USAGE }
    let costUsd = 0
    let end: TurnEnd | null = null
    this.#turn(turn, {
      state: 'pending',
      author: 'agent',
      authorId: agent,
      usage: ZERO_USAGE,
      costUsd: 0,
    })
    const callId = (id: string) => `${turn}-${id}`
    try {
      const events = this.#options.agentFor(lastUser ? textOf(lastUser) : '', agent).run(
        { turnId: turn, history },
        {
          signal,
          approve: (request, stepSignal) =>
            this.#ask(
              `approval-${callId(request.toolCall)}`,
              stepSignal,
              { kind: 'approval', prompt: `Run ${request.name}?`, options: [] },
              { turn, toolCall: callId(request.toolCall) },
              approvalOf,
            ),
          form: (request, stepSignal) =>
            this.#ask(
              `form-${callId(request.id)}`,
              stepSignal,
              { kind: 'form', prompt: request.prompt, options: request.fields },
              { turn, toolCall: null },
              formOf,
            ),
        },
      )
      for await (const event of events) {
        if (event.type === 'machine' && event.machine === 'turn') {
          if (event.event === 'finish') end = 'done'
          if (event.event === 'fail') end = 'error'
          if (event.event === 'cancel') end = 'cancelled'
        }
        if (event.type === 'usage') {
          usage.inputTokens += event.usage.inputTokens
          usage.outputTokens += event.usage.outputTokens
          usage.cacheReadTokens += event.usage.cacheReadTokens ?? 0
          usage.cacheWriteTokens += event.usage.cacheWriteTokens ?? 0
          costUsd += event.costUsd
          this.#turn(turn, { author: 'agent', authorId: agent, usage: { ...usage }, costUsd })
        } else this.#apply(event, turn, callId)
      }
    } catch (error) {
      if (end === null) {
        end = signal.aborted ? 'cancelled' : 'error'
        this.#event({
          type: 'machine',
          machine: 'turn',
          id: turn,
          event: end === 'cancelled' ? 'cancel' : 'fail',
          args: end === 'cancelled' ? [] : [messageOf(error)],
        })
      }
    }
    return end ?? 'error'
  }

  /** Makes the approval resource of a human step, and waits for the answer of the person. */
  #ask<T>(
    id: string,
    signal: AbortSignal,
    attributes: { kind: string; prompt: string; options: string[] },
    to: { turn: string; toolCall: string | null },
    answerOf: (answer: JsonValue) => T,
  ): Promise<T> {
    return new Promise<T>(resolve => {
      this.#answers.set(id, answer => resolve(answerOf(answer)))
      // The run stops waiting at once on an abort (AgentTurn), so only the entry must go.
      signal.addEventListener('abort', () => this.#answers.delete(id), { once: true })
      this.#resource({
        type: 'approval',
        id,
        attributes: { ...attributes, state: 'pending' },
        relationships: {
          turn: { data: { type: 'turn', id: to.turn } },
          toolCall: { data: to.toolCall === null ? null : { type: 'tool-call', id: to.toolCall } },
        },
      })
    })
  }

  #apply(event: AgentEvent, turn: string, callId: (id: string) => string): void {
    switch (event.type) {
      case 'machine':
        if (event.machine === 'turn') {
          const toolArgs = event.event === 'requestTool' || event.event === 'receiveToolResult'
          const args = toolArgs ? event.args.map(arg => callId(String(arg))) : event.args
          this.#event({ type: 'machine', machine: 'turn', id: turn, event: event.event, args })
        } else {
          this.#event({
            type: 'machine',
            machine: 'tool-call',
            id: callId(event.id),
            event: event.event,
            args: event.args,
          })
        }
        return
      case 'tool-call':
        this.#resource({
          type: 'tool-call',
          id: callId(event.toolCall),
          attributes: { name: event.name, arguments: event.arguments },
          relationships: { turn: { data: { type: 'turn', id: turn } } },
        })
        return
      case 'tool-result': {
        const outcome = event.outcome
        this.#resource({
          type: 'tool-call',
          id: callId(event.toolCall),
          attributes: outcome.ok
            ? {
                result: outcome.trimmed ? outcome.text : outcome.value,
                trimmed: outcome.trimmed,
                outputHandle: outcome.handle,
              }
            : { result: null, error: outcome.error },
          relationships: { turn: { data: { type: 'turn', id: turn } } },
        })
        return
      }
      case 'text-delta':
        this.#event({ type: 'token.delta', turn, message: event.message, text: event.text })
        return
      case 'message': {
        this.#turns.get(turn)?.messages.push(event.message)
        if (event.message.role === 'assistant') this.#lastAnswer = textOf(event.message)
        const { role, parts } = storedMessage(event.message, callId)
        this.#message(event.id, turn, role, parts)
        return
      }
      default:
        return
    }
  }
}
