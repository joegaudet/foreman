// The turn machine (ADR 0003). There is one for each turn. A human-in-the-loop step is the
// `awaitingHuman` state with a kind: approval, form or choice.
import { Machine, State, always, transition } from '@switchyard-ts/core'
import type { HumanKind } from '@foreman-ts/protocol'

export class TurnStates extends State {
  declare private readonly brand: never
  static Pending = TurnStates.of('pending')
  static Streaming = TurnStates.of('streaming')
  static AwaitingTool = TurnStates.of('awaitingTool')
  static AwaitingHuman = TurnStates.of('awaitingHuman')
  static Done = TurnStates.of('done', { final: true })
  static Error = TurnStates.of('error', { final: true })
  static Cancelled = TurnStates.of('cancelled', { final: true })
}

const ACTIVE = [
  TurnStates.Pending,
  TurnStates.Streaming,
  TurnStates.AwaitingTool,
  TurnStates.AwaitingHuman,
]

export class TurnMachine extends Machine<TurnStates> {
  /** The context that a snapshot keeps, for a restore after a restart. */
  static override persist = ['pendingTools', 'humanKind', 'error']

  /** The ids of the tool calls that have no result yet. */
  pendingTools: readonly string[] = []
  /** The kind of the human step, in the `awaitingHuman` state. */
  humanKind: HumanKind | null = null
  /** The message of the failure, in the `error` state. */
  error: string | null = null

  get hasNoPendingTools(): boolean {
    return this.pendingTools.length === 0
  }

  @transition({ from: TurnStates.Pending, to: TurnStates.Streaming })
  stream() {}

  @transition({ from: TurnStates.Streaming, to: TurnStates.AwaitingTool })
  @transition({ from: TurnStates.AwaitingTool })
  requestTool(toolCall: string) {
    if (!this.pendingTools.includes(toolCall)) this.pendingTools = [...this.pendingTools, toolCall]
  }

  @transition({ from: TurnStates.AwaitingTool })
  receiveToolResult(toolCall: string) {
    this.pendingTools = this.pendingTools.filter(id => id !== toolCall)
  }

  /** When the last tool call has its result, the model continues. */
  @always({
    from: TurnStates.AwaitingTool,
    to: TurnStates.Streaming,
    guard: (m: TurnMachine) => m.hasNoPendingTools,
  })
  toolsDone() {}

  @transition({
    from: [TurnStates.Streaming, TurnStates.AwaitingTool],
    to: TurnStates.AwaitingHuman,
  })
  requestHuman(kind: HumanKind) {
    this.humanKind = kind
  }

  /** The turn goes back to its tool calls; with none, it streams again. */
  @transition({ from: TurnStates.AwaitingHuman, to: TurnStates.AwaitingTool })
  answerHuman() {
    this.humanKind = null
  }

  @transition({ from: TurnStates.Streaming, to: TurnStates.Done })
  finish() {}

  @transition({ from: ACTIVE, to: TurnStates.Error })
  fail(message: string) {
    this.error = message
    this.pendingTools = []
    this.humanKind = null
  }

  @transition({ from: ACTIVE, to: TurnStates.Cancelled })
  cancel() {
    this.pendingTools = []
    this.humanKind = null
  }
}
