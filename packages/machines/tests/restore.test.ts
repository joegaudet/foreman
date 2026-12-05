// A server keeps the snapshot of each machine, and after a restart it restores the machines
// from it. Then an approval answer resumes the tool call (ADR 0101).
import { describe, expect, it } from 'vitest'
import { SessionMachine, ToolCallMachine, TurnMachine, restoreMachine } from '../src/index.ts'

/** The snapshot as JSON text and back, as a store keeps it. */
const stored = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

describe('restoreMachine', () => {
  it('restores a session with its mode, holder and queue', () => {
    const session = new SessionMachine().start()
    session.setMode('round-robin')
    session.submit(['agent-a', 'agent-b'])
    const copy = restoreMachine('session', stored(session.snapshot()))
    expect(copy.state.value).toBe('agentTurn')
    expect([copy.mode, copy.holder, copy.queue]).toEqual([
      'round-robin',
      'agent-a',
      ['agent-a', 'agent-b'],
    ])
    copy.agentDone()
    expect([copy.state.value, copy.holder]).toEqual(['agentTurn', 'agent-b'])
  })

  it('restores a turn that waits for a person, and the answer resumes its tool call', () => {
    const turn = new TurnMachine().start()
    turn.stream()
    turn.requestTool('c1')
    turn.requestHuman('approval')
    const call = new ToolCallMachine().start()
    call.requestApproval()

    const turnCopy = restoreMachine('turn', stored(turn.snapshot()))
    const callCopy = restoreMachine('tool-call', stored(call.snapshot()))
    expect([turnCopy.state.value, turnCopy.humanKind, turnCopy.pendingTools]).toEqual([
      'awaitingHuman',
      'approval',
      ['c1'],
    ])
    expect(callCopy.state.value).toBe('awaitingApproval')

    turnCopy.answerHuman()
    callCopy.approve()
    callCopy.succeed()
    turnCopy.receiveToolResult('c1')
    expect([turnCopy.state.value, callCopy.state.value]).toEqual(['streaming', 'succeeded'])
  })

  it('restores the reason of a denied call and the message of a failed turn', () => {
    const call = new ToolCallMachine().start()
    call.deny('No')
    expect(restoreMachine('tool-call', stored(call.snapshot())).reason).toBe('No')
    const turn = new TurnMachine().start()
    turn.fail('Boom')
    expect(restoreMachine('turn', stored(turn.snapshot())).error).toBe('Boom')
  })
})
