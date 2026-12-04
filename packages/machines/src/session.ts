// The session machine (ADR 0003). It holds who has the turn, the turn mode, and the agents
// that answer the current message, in order.
import { Machine, State, not, transition } from '@switchyard-ts/core'
import type { TurnMode } from '@foreman-ts/protocol'

export class SessionStates extends State {
  declare private readonly brand: never
  /** Nobody holds the turn. */
  static Idle = SessionStates.of('idle')
  /** A user holds the turn. */
  static UserTurn = SessionStates.of('userTurn')
  /** An agent holds the turn. */
  static AgentTurn = SessionStates.of('agentTurn')
  /** An agent gives the turn to another agent. */
  static Handoff = SessionStates.of('handoff')
  static Paused = SessionStates.of('paused')
  static Closed = SessionStates.of('closed', { final: true })
}

const OPEN = [
  SessionStates.Idle,
  SessionStates.UserTurn,
  SessionStates.AgentTurn,
  SessionStates.Handoff,
  SessionStates.Paused,
]

export class SessionMachine extends Machine<SessionStates> {
  /** The context that a snapshot keeps, for a restore after a restart. */
  static override persist = ['mode', 'holder', 'queue', 'handoffTo']

  /** How the agents take turns. */
  mode: TurnMode = 'strict'
  /** The id of the user or agent that holds the turn, or null. */
  holder: string | null = null
  /** The agents that answer the current message, in order. The first one holds the turn. */
  queue: readonly string[] = []
  /** The agent that gets the turn in the `handoff` state. */
  handoffTo: string | null = null

  /** True when another agent of the queue answers after the current one. */
  get hasNextAgent(): boolean {
    return this.queue.length > 1
  }

  /** True when an agent can give the turn to another agent (moderator and handoff modes). */
  get allowsHandoff(): boolean {
    return this.mode === 'moderator' || this.mode === 'handoff'
  }

  @transition({ from: SessionStates.Idle, to: SessionStates.UserTurn })
  claim(holder: string) {
    this.holder = holder
  }

  @transition({ from: SessionStates.UserTurn, to: SessionStates.Idle })
  release() {
    this.holder = null
  }

  @transition({ from: [SessionStates.Idle, SessionStates.UserTurn], to: SessionStates.AgentTurn })
  submit(agents: readonly string[]) {
    this.queue = [...agents]
    this.holder = agents[0] ?? null
  }

  @transition({
    from: SessionStates.AgentTurn,
    to: SessionStates.Handoff,
    guard: (m: SessionMachine) => m.allowsHandoff,
  })
  handOff(agent: string) {
    this.handoffTo = agent
  }

  @transition({ from: SessionStates.Handoff, to: SessionStates.AgentTurn })
  acceptHandoff() {
    this.queue = this.handoffTo === null ? this.queue : [this.handoffTo, ...this.queue.slice(1)]
    this.holder = this.handoffTo
    this.handoffTo = null
  }

  @transition({
    from: SessionStates.AgentTurn,
    to: SessionStates.AgentTurn,
    guard: (m: SessionMachine) => m.hasNextAgent,
  })
  @transition({
    from: SessionStates.AgentTurn,
    to: SessionStates.Idle,
    guard: not((m: SessionMachine) => m.hasNextAgent),
  })
  agentDone() {
    this.queue = this.queue.slice(1)
    this.holder = this.queue[0] ?? null
  }

  /** `stop` is a member of Machine, so the method has another name. */
  @transition({
    event: 'stop',
    from: [SessionStates.AgentTurn, SessionStates.Handoff],
    to: SessionStates.Idle,
  })
  stopAgents() {
    this.queue = []
    this.holder = null
    this.handoffTo = null
  }

  @transition({ from: [SessionStates.Idle, SessionStates.UserTurn], to: SessionStates.Paused })
  pause() {
    this.holder = null
  }

  @transition({ from: SessionStates.Paused, to: SessionStates.Idle })
  resume() {}

  @transition({ from: SessionStates.Idle })
  setMode(mode: TurnMode) {
    this.mode = mode
  }

  @transition({ from: OPEN, to: SessionStates.Closed })
  close() {
    this.queue = []
    this.holder = null
    this.handoffTo = null
  }
}
