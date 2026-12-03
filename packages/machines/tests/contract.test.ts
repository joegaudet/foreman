// Each machine has exactly the states and the events of the contract in @foreman-ts/protocol.
import { describe, expect, it } from 'vitest'
import { describeInterface, states, toGraph } from '@switchyard-ts/graph'
import { MACHINES } from '@foreman-ts/protocol'
import type { MachineName } from '@foreman-ts/protocol'
import { MACHINE_CLASSES } from '../src/index.ts'

describe('the machines and the protocol contract', () => {
  for (const name of Object.keys(MACHINES) as MachineName[]) {
    const Class = MACHINE_CLASSES[name]
    const graph = toGraph(Class)

    it(`${name}: has the states of the contract`, () => {
      const ids = states(graph)
        .slice(1)
        .map(state => state.id)
      expect(ids).toEqual([...MACHINES[name].states])
    })

    it(`${name}: has the events of the contract`, () => {
      const events = describeInterface(Class).events.map(event => event.name)
      expect([...events].sort()).toEqual(Object.keys(MACHINES[name].events).sort())
    })
  }

  it('makes the final states final', () => {
    const finals = (name: MachineName) =>
      states(toGraph(MACHINE_CLASSES[name]))
        .filter(state => state.type === 'final')
        .map(state => state.id)
    expect(finals('session')).toEqual(['closed'])
    expect(finals('turn')).toEqual(['done', 'error', 'cancelled'])
    expect(finals('tool-call')).toEqual(['succeeded', 'failed', 'denied', 'cancelled'])
  })
})
