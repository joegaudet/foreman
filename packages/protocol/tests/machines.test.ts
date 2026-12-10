import { describe, expect, it } from 'vitest'
import {
  HUMAN_KINDS,
  MACHINES,
  SESSION_EVENTS,
  SESSION_STATES,
  TOOL_CALL_EVENTS,
  TOOL_CALL_STATES,
  TURN_EVENTS,
  TURN_MODES,
  TURN_STATES,
  checkMachineEvent,
} from '../src/index.ts'

describe('the machine contract (ADR 0003)', () => {
  it('names the states of each machine', () => {
    expect(SESSION_STATES).toEqual(['idle', 'userTurn', 'agentTurn', 'handoff', 'paused', 'closed'])
    expect(TURN_STATES).toEqual([
      'pending',
      'streaming',
      'awaitingTool',
      'awaitingHuman',
      'done',
      'error',
      'cancelled',
    ])
    expect(TOOL_CALL_STATES).toEqual([
      'proposed',
      'awaitingApproval',
      'running',
      'succeeded',
      'failed',
      'denied',
      'cancelled',
    ])
  })

  it('names the turn modes and the kinds of human step', () => {
    expect(TURN_MODES).toEqual(['strict', 'round-robin', 'moderator', 'handoff'])
    expect(HUMAN_KINDS).toEqual(['approval', 'form', 'choice'])
  })

  it('names the events of each machine with their arguments', () => {
    expect(Object.keys(SESSION_EVENTS)).toEqual([
      'claim',
      'release',
      'submit',
      'handOff',
      'acceptHandoff',
      'agentDone',
      'stop',
      'pause',
      'resume',
      'setMode',
      'close',
    ])
    expect(Object.keys(TURN_EVENTS)).toEqual([
      'stream',
      'requestTool',
      'receiveToolResult',
      'requestHuman',
      'answerHuman',
      'finish',
      'fail',
      'cancel',
    ])
    expect(Object.keys(TOOL_CALL_EVENTS)).toEqual([
      'requestApproval',
      'approve',
      'deny',
      'run',
      'succeed',
      'fail',
      'cancel',
    ])
    expect(MACHINES['tool-call'].events).toBe(TOOL_CALL_EVENTS)
  })

  it('accepts the arguments of an event', () => {
    expect(checkMachineEvent('session', 'submit', [['agent-a', 'agent-b']])).toBeNull()
    expect(checkMachineEvent('session', 'setMode', ['moderator'])).toBeNull()
    expect(checkMachineEvent('turn', 'requestHuman', ['form'])).toBeNull()
    expect(checkMachineEvent('tool-call', 'deny', [])).toBeNull()
    expect(checkMachineEvent('tool-call', 'deny', ['Not safe'])).toBeNull()
  })

  it('refuses an event that the machine does not have, and wrong arguments', () => {
    expect(checkMachineEvent('session', 'explode', [])).toBe('session has no event explode')
    expect(checkMachineEvent('session', 'toString', [])).toBe('session has no event toString')
    expect(checkMachineEvent('session', 'submit', [[]])).toBe(
      'args[0] must be a list of one or more names',
    )
    expect(checkMachineEvent('session', 'setMode', ['chaos'])).toBe(
      'args[0] must be one of strict, round-robin, moderator, handoff',
    )
    expect(checkMachineEvent('turn', 'fail', [])).toBe('fail takes 1 arguments, not 0')
    expect(checkMachineEvent('turn', 'finish', ['x'])).toBe('finish takes 0 arguments, not 1')
    expect(checkMachineEvent('tool-call', 'deny', ['a', 'b'])).toBe(
      'deny takes 0 to 1 arguments, not 2',
    )
    expect(checkMachineEvent('turn', 'requestTool', [''])).toBe('args[0] must be a name')
  })
})
