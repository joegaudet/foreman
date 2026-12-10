import { describe, expect, it } from 'vitest'
import type { MachineEvent } from '@foreman-ts/protocol'
import { TurnMachine, TurnStates, applyMachineEvent, createMachine } from '../src/index.ts'

const envelope = { v: 1, session: 's1', seq: 0, at: '2026-12-03T10:00:00Z' } as const

describe('applyMachineEvent', () => {
  it('applies a machine event of the protocol to the copy of a client', () => {
    const turn = createMachine('turn')
    expect(turn).toBeInstanceOf(TurnMachine)
    const events: MachineEvent[] = [
      { ...envelope, type: 'machine', machine: 'turn', id: 't1', event: 'stream', args: [] },
      {
        ...envelope,
        type: 'machine',
        machine: 'turn',
        id: 't1',
        event: 'requestTool',
        args: ['c1'],
      },
    ]
    for (const event of events) applyMachineEvent(turn, event)
    expect(turn.matches(TurnStates.AwaitingTool)).toBe(true)
  })

  it('refuses an event for a machine of another kind', () => {
    const turn = createMachine('turn')
    const event: MachineEvent = {
      ...envelope,
      type: 'machine',
      machine: 'session',
      id: 's1',
      event: 'close',
      args: [],
    }
    expect(() => applyMachineEvent(turn, event)).toThrow(
      'applyMachineEvent: a session event cannot go to a TurnMachine',
    )
  })
})
