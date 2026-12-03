import { describe, expect, it } from 'vitest'
import { TurnMachine, TurnStates } from '../src/index.ts'

const inState = (m: TurnMachine, state: TurnStates) => expect(m.matches(state)).toBe(true)

describe('TurnMachine', () => {
  it('streams and finishes', () => {
    const m = new TurnMachine()
    inState(m, TurnStates.Pending)
    m.stream()
    inState(m, TurnStates.Streaming)
    m.finish()
    inState(m, TurnStates.Done)
    expect(m.status).toBe('done')
  })

  it('waits until each tool call of the turn has a result', () => {
    const m = new TurnMachine()
    m.stream()
    m.requestTool('c1')
    m.requestTool('c2')
    inState(m, TurnStates.AwaitingTool)
    expect(m.pendingTools).toEqual(['c1', 'c2'])
    m.receiveToolResult('c1')
    inState(m, TurnStates.AwaitingTool)
    m.receiveToolResult('c2')
    inState(m, TurnStates.Streaming)
    expect(m.pendingTools).toEqual([])
  })

  it('ignores a result for a tool call that it does not wait for', () => {
    const m = new TurnMachine()
    m.stream()
    m.requestTool('c1')
    m.receiveToolResult('c9')
    inState(m, TurnStates.AwaitingTool)
    expect(m.pendingTools).toEqual(['c1'])
  })

  it('waits for a person, then goes back to the tools or to the stream', () => {
    const m = new TurnMachine()
    m.stream()
    m.requestTool('c1')
    m.requestHuman('approval')
    inState(m, TurnStates.AwaitingHuman)
    expect(m.humanKind).toBe('approval')
    m.answerHuman()
    inState(m, TurnStates.AwaitingTool)
    expect(m.humanKind).toBeNull()

    const form = new TurnMachine()
    form.stream()
    form.requestHuman('form')
    form.answerHuman()
    inState(form, TurnStates.Streaming)
  })

  it('fails with a message, and cancels from each state that is not final', () => {
    const m = new TurnMachine()
    m.stream()
    m.fail('The provider is down')
    inState(m, TurnStates.Error)
    expect(m.error).toBe('The provider is down')

    for (const prepare of [
      () => {},
      (t: TurnMachine) => t.stream(),
      (t: TurnMachine) => (t.stream(), t.requestTool('c1')),
      (t: TurnMachine) => (t.stream(), t.requestHuman('choice')),
    ]) {
      const t = new TurnMachine()
      prepare(t)
      t.cancel()
      inState(t, TurnStates.Cancelled)
    }
  })
})
