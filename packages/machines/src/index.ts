import type { MachineSnapshot } from '@switchyard-ts/core'
import type { MachineEvent, MachineName } from '@foreman-ts/protocol'
import { SessionMachine } from './session'
import { ToolCallMachine } from './tool-call'
import { TurnMachine } from './turn'

export { SessionMachine, SessionStates } from './session'
export { ToolCallMachine, ToolCallStates } from './tool-call'
export { TurnMachine, TurnStates } from './turn'

/** The class of each machine of the protocol. */
export const MACHINE_CLASSES = {
  session: SessionMachine,
  turn: TurnMachine,
  'tool-call': ToolCallMachine,
} as const

/** The machine of each name. */
export interface MachineOf {
  session: SessionMachine
  turn: TurnMachine
  'tool-call': ToolCallMachine
}

/** A new machine of the protocol, in its first state. */
export function createMachine<N extends MachineName>(name: N): MachineOf[N] {
  const machines: { [K in MachineName]: () => MachineOf[K] } = {
    session: () => new SessionMachine(),
    turn: () => new TurnMachine(),
    'tool-call': () => new ToolCallMachine(),
  }
  return machines[name]()
}

/**
 * A machine of the protocol in the state and the context of `snapshot` (the `snapshot()` of a
 * machine, as JSON). A server restores its machines so after a restart (ADR 0101).
 */
export function restoreMachine<N extends MachineName>(
  name: N,
  snapshot: MachineSnapshot,
): MachineOf[N] {
  const machine = createMachine(name)
  machine.restore(snapshot)
  return machine
}

/**
 * Applies a machine event of the server to the copy of a client (ADR 0003). The event must come
 * from parseEvent, which checked its name and its arguments.
 */
export function applyMachineEvent(machine: MachineOf[MachineName], event: MachineEvent): void {
  const Class = MACHINE_CLASSES[event.machine]
  if (!(machine instanceof Class))
    throw new Error(
      `applyMachineEvent: a ${event.machine} event cannot go to a ${machine.constructor.name}`,
    )
  machine.send(event.event, ...event.args)
}
