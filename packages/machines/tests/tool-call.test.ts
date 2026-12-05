import { describe, expect, it } from 'vitest'
import { ToolCallMachine, ToolCallStates } from '../src/index.ts'

const inState = (m: ToolCallMachine, state: ToolCallStates) => expect(m.matches(state)).toBe(true)

describe('ToolCallMachine', () => {
  it('runs at once with the auto policy, and succeeds', () => {
    const m = new ToolCallMachine()
    inState(m, ToolCallStates.Proposed)
    m.run()
    inState(m, ToolCallStates.Running)
    m.succeed()
    inState(m, ToolCallStates.Succeeded)
  })

  it('asks for approval, and runs when a person approves', () => {
    const m = new ToolCallMachine()
    m.requestApproval()
    inState(m, ToolCallStates.AwaitingApproval)
    expect(m.can['run']).toBe(false)
    m.approve()
    inState(m, ToolCallStates.Running)
  })

  it('is denied by a person or by the policy, with a reason', () => {
    const asked = new ToolCallMachine()
    asked.requestApproval()
    asked.deny('Not safe')
    inState(asked, ToolCallStates.Denied)
    expect(asked.reason).toBe('Not safe')

    const policy = new ToolCallMachine()
    policy.deny()
    inState(policy, ToolCallStates.Denied)
    expect(policy.reason).toBeNull()
  })

  it('fails with a message, and cancels before it ends', () => {
    const m = new ToolCallMachine()
    m.run()
    m.fail('Timeout')
    inState(m, ToolCallStates.Failed)
    expect(m.reason).toBe('Timeout')

    for (const prepare of [
      () => {},
      (t: ToolCallMachine) => t.requestApproval(),
      (t: ToolCallMachine) => t.run(),
    ]) {
      const t = new ToolCallMachine()
      prepare(t)
      t.cancel()
      inState(t, ToolCallStates.Cancelled)
    }
  })
})
