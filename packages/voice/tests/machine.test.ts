import { describe, expect, it } from 'vitest'
import { coverage, shortestPaths, simplePaths } from '@switchyard-ts/test'
import type { ModelEvent } from '@switchyard-ts/test'
import { VOICE_STATES, VoiceMachine, VoiceStates } from '../src/index.ts'

const inState = (m: VoiceMachine, state: VoiceStates) => expect(m.matches(state)).toBe(true)

describe('VoiceMachine', () => {
  it('listens, thinks and goes back to idle (turn by turn)', () => {
    const m = new VoiceMachine()
    inState(m, VoiceStates.Idle)
    m.listen()
    inState(m, VoiceStates.Listening)
    m.transcribe()
    inState(m, VoiceStates.Thinking)
    m.finish()
    inState(m, VoiceStates.Idle)
  })

  it('speaks an answer and goes back to idle', () => {
    const m = new VoiceMachine()
    m.listen()
    m.transcribe()
    m.speak()
    inState(m, VoiceStates.Speaking)
    m.finishSpeaking()
    inState(m, VoiceStates.Idle)
  })

  it('in duplex, connects, and listens again after it speaks', () => {
    const m = new VoiceMachine()
    m.connect()
    inState(m, VoiceStates.Connecting)
    m.connected()
    inState(m, VoiceStates.Listening)
    expect(m.duplex).toBe(true)
    m.transcribe()
    m.speak()
    m.finishSpeaking()
    inState(m, VoiceStates.Listening)
    m.disconnect()
    inState(m, VoiceStates.Idle)
    expect(m.duplex).toBe(false)
  })

  it('in duplex, speaks while it listens, and the user can barge in', () => {
    const m = new VoiceMachine()
    m.connect()
    m.connected()
    m.speak()
    inState(m, VoiceStates.Speaking)
    m.bargeIn()
    inState(m, VoiceStates.Listening)
    expect(m.bargeIns).toBe(1)
  })

  it('does not speak while it listens, when it is not duplex', () => {
    const m = new VoiceMachine()
    m.listen()
    expect(m.can['speak']).toBe(false)
  })

  it('fails with a message, and resets', () => {
    const m = new VoiceMachine()
    m.listen()
    m.fail('No microphone')
    inState(m, VoiceStates.Error)
    expect(m.error).toBe('No microphone')
    m.reset()
    inState(m, VoiceStates.Idle)
    expect(m.error).toBeNull()
  })

  it('cancels from each active state', () => {
    for (const prepare of [
      (v: VoiceMachine) => v.listen(),
      (v: VoiceMachine) => (v.listen(), v.transcribe()),
      (v: VoiceMachine) => (v.listen(), v.transcribe(), v.speak()),
      (v: VoiceMachine) => v.connect(),
    ]) {
      const v = new VoiceMachine()
      prepare(v)
      v.cancel()
      inState(v, VoiceStates.Idle)
    }
  })

  it('lists its states', () => {
    expect([...VOICE_STATES].sort()).toEqual(
      ['connecting', 'error', 'idle', 'listening', 'speaking', 'thinking'].sort(),
    )
  })
})

describe('VoiceMachine model tests', () => {
  const create = () => new VoiceMachine()
  const events: ModelEvent[] = [
    { type: 'listen' },
    { type: 'transcribe' },
    { type: 'finish' },
    { type: 'speak' },
    { type: 'finishSpeaking' },
    { type: 'bargeIn' },
    { type: 'connect' },
    { type: 'connected' },
    { type: 'disconnect' },
    { type: 'cancel' },
    { type: 'fail', args: ['Boom'] },
    { type: 'reset' },
  ]
  const key = (m: VoiceMachine) => `${m.snapshot().configuration.join(' ')} ${m.duplex}`

  it('a shortest path reaches each state', () => {
    const reached = new Set(shortestPaths(create, { events, key }).flatMap(path => path.state))
    expect([...reached].sort()).toEqual([...VOICE_STATES].sort())
  })

  it('the simple paths and one more event take each transition', () => {
    const cov = coverage(VoiceMachine)
    const replay = (steps: { event: string; args: unknown[] }[]) => {
      const m = create()
      for (const step of steps) m.send(step.event, ...step.args)
      return m
    }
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
})
