import { describe, expect, it } from 'vitest'
import { InspectorMachine, InspectorStates } from '../src/machine.ts'

describe('InspectorMachine', () => {
  it('starts on the list of the turns', () => {
    const inspector = new InspectorMachine().start()
    expect(inspector.state.value).toBe('turns')
    expect(inspector.tab).toBe('turns')
    expect(inspector.turnId).toBe(null)
  })

  it('selects a turn, selects another turn, and goes back to the list', () => {
    const inspector = new InspectorMachine().start()
    inspector.selectTurn('a1')
    expect(inspector.matches(InspectorStates.Turn)).toBe(true)
    expect(inspector.turnId).toBe('a1')
    expect(inspector.tab).toBe('turns')
    inspector.selectTurn('a2')
    expect(inspector.turnId).toBe('a2')
    inspector.back()
    expect(inspector.state.value).toBe('turns')
    expect(inspector.turnId).toBe(null)
  })

  it('shows the machines and the events, and goes back to the turns', () => {
    const inspector = new InspectorMachine().start()
    inspector.selectTurn('a1')
    inspector.showMachines()
    expect(inspector.state.value).toBe('machines')
    expect(inspector.tab).toBe('machines')
    expect(inspector.turnId).toBe(null)
    expect(inspector.can.back).toBe(false)
    inspector.showEvents()
    expect(inspector.state.value).toBe('events')
    expect(inspector.tab).toBe('events')
    inspector.showTurns()
    expect(inspector.state.value).toBe('turns')
  })

  it('keeps the turn that it showed last, so the list can give it the focus again', () => {
    const inspector = new InspectorMachine().start()
    expect(inspector.lastTurnId).toBe(null)
    inspector.selectTurn('a1')
    inspector.back()
    expect(inspector.lastTurnId).toBe('a1')
    inspector.selectTurn('a2')
    expect(inspector.lastTurnId).toBe(null)
    inspector.back()
    inspector.showEvents()
    expect(inspector.lastTurnId).toBe(null)
  })

  it('selects a turn only from the turns tab', () => {
    const inspector = new InspectorMachine().start()
    inspector.showEvents()
    expect(inspector.can.selectTurn).toBe(false)
  })

  it('goes to a tab by its name', () => {
    const inspector = new InspectorMachine().start()
    inspector.show('events')
    expect(inspector.state.value).toBe('events')
    inspector.show('machines')
    expect(inspector.state.value).toBe('machines')
    inspector.show('turns')
    expect(inspector.state.value).toBe('turns')
    inspector.show('unknown')
    expect(inspector.state.value).toBe('turns')
  })
})
