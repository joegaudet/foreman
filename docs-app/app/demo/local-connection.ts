// The connection of the demo: the browser-only mode of decision 4 (ADR 0075). It runs a core
// `Agent` in the page for each message, and gives the chat the same session events and
// resources that the Node server sends over Dovetail. It keeps no state on a server, so a new
// page starts a new session.
import type { Agent, AgentEvent, ApprovalAnswer } from '@foreman-ts/core'
import type { ChatCommand, ChatConnection, ChatSink } from '@foreman-ts/ember'
import type { JsonValue, MessagePart, ProviderMessage } from '@foreman-ts/protocol'

export interface LocalConnectionOptions {
  /** The id of the session. */
  session: string
  /** The id of the agent that answers. */
  agent: string
  /** The id of the user. */
  user: string
  /** Gives the agent that answers a new message. */
  agentFor: (text: string) => Agent
  /** The time of the resources and the events. Default: the system clock. */
  clock?: () => Date
}

interface Run {
  abort: AbortController
  done: Promise<void>
}

const ZERO_USAGE = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** The text parts of a provider message. */
function textParts(message: ProviderMessage): { type: 'text'; text: string }[] {
  return message.content.flatMap(part =>
    part.type === 'text' ? [{ type: 'text' as const, text: part.text }] : [],
  )
}

/** A `ChatConnection` that runs the agent in the page. */
export class LocalConnection implements ChatConnection {
  readonly #options: LocalConnectionOptions
  readonly #sinks = new Set<ChatSink>()
  readonly #approvals = new Map<string, (answer: ApprovalAnswer) => void>()
  readonly #history: ProviderMessage[] = []
  #seq = 0
  #ids = 0
  #last: string | null = null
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
        if (this.#run !== null) throw new Error('The agent holds the turn. Wait or stop it.')
        this.#start(command.text)
        return
      case 'stop':
        this.#run?.abort.abort()
        return
      case 'answer': {
        const resolve = this.#approvals.get(command.approval)
        if (resolve === undefined) throw new Error('This step has no open question.')
        this.#approvals.delete(command.approval)
        resolve(command.answer === 'approve' ? { approved: true } : { approved: false })
        return
      }
      default:
        throw new Error(`The demo cannot do “${command.type}”. The Node server can.`)
    }
  }

  /** Resolves when the current run ends. */
  settled(): Promise<void> {
    return this.#run?.done ?? Promise.resolve()
  }

  /** The text of the last answer of the agent. */
  get lastAnswer(): string {
    const last = this.#history.findLast(message => message.role === 'assistant')
    return last === undefined
      ? ''
      : textParts(last)
          .map(part => part.text)
          .join('')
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

  #turn(id: string, parent: string | null, attributes: Record<string, unknown>): void {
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

  #message(id: string, turn: string, role: 'user' | 'assistant', parts: MessagePart[]): void {
    this.#resource({
      type: 'message',
      id,
      attributes: { role, parts, createdAt: this.#now() },
      relationships: { turn: { data: { type: 'turn', id: turn } } },
    })
  }

  #start(text: string): void {
    const { agent, user } = this.#options
    const userTurn = this.#id('turn')
    this.#turn(userTurn, this.#last, {
      state: 'done',
      author: 'user',
      authorId: user,
      usage: ZERO_USAGE,
      costUsd: 0,
    })
    this.#message(`${userTurn}-m`, userTurn, 'user', [{ type: 'text', text }])
    this.#history.push({ role: 'user', content: [{ type: 'text', text }] })
    const agentTurn = this.#id('turn')
    this.#last = agentTurn
    this.#turn(agentTurn, userTurn, {
      state: 'pending',
      author: 'agent',
      authorId: agent,
      usage: ZERO_USAGE,
      costUsd: 0,
    })
    this.#session('submit', [[agent]])
    const abort = new AbortController()
    const run: Run = { abort, done: Promise.resolve() }
    this.#run = run
    run.done = this.#runAgent(text, agentTurn, userTurn, abort.signal).finally(() => {
      this.#run = null
    })
  }

  async #runAgent(text: string, turn: string, parent: string, signal: AbortSignal): Promise<void> {
    const callId = (id: string) => `${turn}-${id}`
    const usage = { ...ZERO_USAGE }
    let costUsd = 0
    let state = 'pending'
    const track = (event: AgentEvent) => {
      if (event.type !== 'machine' || event.machine !== 'turn') return
      if (event.event === 'finish') state = 'done'
      if (event.event === 'fail') state = 'error'
      if (event.event === 'cancel') state = 'cancelled'
    }
    try {
      const agent = this.#options.agentFor(text)
      const events = agent.run(
        { turnId: turn, history: [...this.#history] },
        {
          signal,
          approve: request =>
            new Promise<ApprovalAnswer>(resolve => {
              const id = `approval-${callId(request.toolCall)}`
              this.#approvals.set(id, resolve)
              this.#resource({
                type: 'approval',
                id,
                attributes: {
                  kind: 'approval',
                  state: 'pending',
                  prompt: `Run ${request.name}?`,
                  options: [],
                },
                relationships: {
                  turn: { data: { type: 'turn', id: turn } },
                  toolCall: { data: { type: 'tool-call', id: callId(request.toolCall) } },
                },
              })
            }),
        },
      )
      for await (const event of events) {
        track(event)
        this.#apply(
          event,
          turn,
          parent,
          callId,
          usage,
          value => (costUsd += value),
          () => costUsd,
        )
      }
    } catch (error) {
      if (state === 'pending' || state === 'streaming') {
        const event = signal.aborted ? 'cancel' : 'fail'
        this.#event({
          type: 'machine',
          machine: 'turn',
          id: turn,
          event,
          args: event === 'fail' ? [messageOf(error)] : [],
        })
        state = signal.aborted ? 'cancelled' : 'error'
      }
    }
    if (state === 'cancelled') {
      this.#session('stop')
      return
    }
    this.#session('agentDone')
    this.#event({
      type: 'notification',
      kind: state === 'done' ? 'run-done' : 'error',
      title: state === 'done' ? 'The answer is done.' : 'The turn failed.',
      turn,
    })
  }

  #apply(
    event: AgentEvent,
    turn: string,
    parent: string,
    callId: (id: string) => string,
    usage: typeof ZERO_USAGE,
    addCost: (value: number) => void,
    cost: () => number,
  ): void {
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
      case 'message':
        this.#history.push(event.message)
        if (event.message.role === 'assistant') {
          this.#message(event.id, turn, 'assistant', textParts(event.message))
        }
        return
      case 'usage':
        usage.inputTokens += event.usage.inputTokens
        usage.outputTokens += event.usage.outputTokens
        usage.cacheReadTokens += event.usage.cacheReadTokens ?? 0
        usage.cacheWriteTokens += event.usage.cacheWriteTokens ?? 0
        addCost(event.costUsd)
        this.#turn(turn, parent, {
          author: 'agent',
          authorId: this.#options.agent,
          usage: { ...usage },
          costUsd: cost(),
        })
        return
      default:
        return
    }
  }
}
