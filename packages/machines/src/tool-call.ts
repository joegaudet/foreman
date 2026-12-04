// The tool-call machine (ADR 0003). There is one for each call. The approval policy of the tool
// (ADR 0009) chooses the first event: `run` (auto), `requestApproval` (ask) or `deny` (deny).
import { Machine, State, transition } from '@switchyard-ts/core'

export class ToolCallStates extends State {
  declare private readonly brand: never
  static Proposed = ToolCallStates.of('proposed')
  static AwaitingApproval = ToolCallStates.of('awaitingApproval')
  static Running = ToolCallStates.of('running')
  static Succeeded = ToolCallStates.of('succeeded', { final: true })
  static Failed = ToolCallStates.of('failed', { final: true })
  static Denied = ToolCallStates.of('denied', { final: true })
  static Cancelled = ToolCallStates.of('cancelled', { final: true })
}

export class ToolCallMachine extends Machine<ToolCallStates> {
  /** The context that a snapshot keeps, for a restore after a restart. */
  static override persist = ['reason']

  /** Why the call was denied or failed, or null. */
  reason: string | null = null

  @transition({ from: ToolCallStates.Proposed, to: ToolCallStates.AwaitingApproval })
  requestApproval() {}

  @transition({ from: ToolCallStates.AwaitingApproval, to: ToolCallStates.Running })
  approve() {}

  @transition({
    from: [ToolCallStates.Proposed, ToolCallStates.AwaitingApproval],
    to: ToolCallStates.Denied,
  })
  deny(reason?: string) {
    this.reason = reason ?? null
  }

  @transition({ from: ToolCallStates.Proposed, to: ToolCallStates.Running })
  run() {}

  @transition({ from: ToolCallStates.Running, to: ToolCallStates.Succeeded })
  succeed() {}

  @transition({ from: ToolCallStates.Running, to: ToolCallStates.Failed })
  fail(message: string) {
    this.reason = message
  }

  @transition({
    from: [ToolCallStates.Proposed, ToolCallStates.AwaitingApproval, ToolCallStates.Running],
    to: ToolCallStates.Cancelled,
  })
  cancel() {}
}
