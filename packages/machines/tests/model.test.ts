// Switchyard model tests: the paths of each machine reach each state and take each
// transition.
import { describe, expect, it } from 'vitest'
import { coverage, shortestPaths, simplePaths } from '@switchyard-ts/test'
import type { ModelEvent } from '@switchyard-ts/test'
import type { Machine } from '@switchyard-ts/core'
import { MACHINES } from '@foreman-ts/protocol'
import type { MachineName } from '@foreman-ts/protocol'
import { MACHINE_CLASSES, SessionMachine, ToolCallMachine, TurnMachine } from '../src/index.ts'

interface Model {
  create: () => Machine<unknown>
  events: ModelEvent[]
  /** The state and the context that make two machines the same, for the path search. */
  key: (m: Machine<unknown>) => string
}

const configuration = (m: Machine<unknown>) => m.snapshot().configuration.join(' ')

const MODELS: Record<MachineName, Model> = {
  session: {
    create: () => new SessionMachine(),
    events: [
      { type: 'claim', args: ['u1'] },
      { type: 'release' },
      { type: 'submit', args: [['agent-a', 'agent-b']] },
      { type: 'handOff', args: ['agent-c'] },
      { type: 'acceptHandoff' },
      { type: 'agentDone' },
      { type: 'stop' },
      { type: 'pause' },
      { type: 'resume' },
      { type: 'setMode', args: ['moderator'] },
      { type: 'close' },
    ],
    key: m => {
      const s = m as SessionMachine
      return `${configuration(s)} ${s.mode} ${s.queue.length}`
    },
  },
  turn: {
    create: () => new TurnMachine(),
    events: [
      { type: 'stream' },
      { type: 'requestTool', args: ['c1'] },
      { type: 'requestTool', args: ['c2'] },
      { type: 'receiveToolResult', args: ['c1'] },
      { type: 'requestHuman', args: ['approval'] },
      { type: 'answerHuman' },
      { type: 'finish' },
      { type: 'fail', args: ['Boom'] },
      { type: 'cancel' },
    ],
    key: m => `${configuration(m)} ${(m as TurnMachine).pendingTools.length}`,
  },
  'tool-call': {
    create: () => new ToolCallMachine(),
    events: [
      { type: 'requestApproval' },
      { type: 'approve' },
      { type: 'deny', args: ['No'] },
      { type: 'run' },
      { type: 'succeed' },
      { type: 'fail', args: ['Boom'] },
      { type: 'cancel' },
    ],
    key: configuration,
  },
}

describe('model tests', () => {
  for (const name of Object.keys(MODELS) as MachineName[]) {
    const { create, events, key } = MODELS[name]

    it(`${name}: the model events are the events of the contract`, () => {
      expect([...new Set(events.map(event => event.type))].sort()).toEqual(
        Object.keys(MACHINES[name].events).sort(),
      )
    })

    it(`${name}: a shortest path reaches each state`, () => {
      const reached = new Set(shortestPaths(create, { events, key }).flatMap(path => path.state))
      expect([...reached].sort()).toEqual([...MACHINES[name].states].sort())
    })

    it(`${name}: the simple paths and one more event take each transition`, () => {
      const cov = coverage(MACHINE_CLASSES[name])
      const replay = (steps: { event: string; args: unknown[] }[]) => {
        const m = create()
        for (const step of steps) m.send(step.event, ...step.args)
        return m
      }
      // A simple path stops before a state that it reached before. One more event from the end
      // of each path takes the transitions back to such a state.
      const paths = [[], ...simplePaths(create, { events, key, maxDepth: 8 }).map(p => p.steps)]
      for (const steps of paths) {
        for (const event of events) {
          if (!replay(steps).can[event.type]) continue
          const m = create()
          const stop = cov.track(m)
          for (const step of [...steps, { event: event.type, args: event.args ?? [] }])
            m.send(step.event, ...step.args)
          stop()
        }
      }
      const report = cov.report()
      expect(report.states.missing, String(report)).toEqual([])
      expect(report.transitions.missing, String(report)).toEqual([])
    })
  }
})
