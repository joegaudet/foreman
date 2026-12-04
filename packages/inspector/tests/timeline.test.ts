import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@foreman-ts/protocol'
import { Timeline, durationMs } from '../src/timeline.ts'

const envelope = (seq: number, at: string) => ({ v: 1 as const, session: 's1', seq, at })

const turn$ = (seq: number, at: string, id: string, event: string): SessionEvent =>
  ({ ...envelope(seq, at), type: 'machine', machine: 'turn', id, event, args: [] }) as SessionEvent

const call$ = (seq: number, at: string, id: string, event: string): SessionEvent =>
  ({
    ...envelope(seq, at),
    type: 'machine',
    machine: 'tool-call',
    id,
    event,
    args: [],
  }) as SessionEvent

const delta = (seq: number, at: string, turn: string): SessionEvent => ({
  ...envelope(seq, at),
  type: 'token.delta',
  turn,
  message: `${turn}-m`,
  text: 'Hi',
})

const T = (seconds: number) => new Date(Date.UTC(2026, 11, 4, 0, 0, seconds)).toISOString()

describe('durationMs', () => {
  it('gives the time between two ISO times, or null when one is missing', () => {
    expect(durationMs(T(1), T(3))).toBe(2000)
    expect(durationMs(null, T(3))).toBe(null)
    expect(durationMs(T(1), null)).toBe(null)
    expect(durationMs('not a time', T(1))).toBe(null)
  })
})

describe('Timeline', () => {
  it('times a turn from its first event to its last machine event', () => {
    const timeline = new Timeline()
    timeline.add(turn$(0, T(1), 'a1', 'stream'))
    timeline.add(delta(1, T(2), 'a1'))
    timeline.add(delta(2, T(3), 'a1'))
    expect(timeline.turn('a1')).toEqual({
      startedAt: T(1),
      firstTokenAt: T(2),
      endedAt: null,
      latencyMs: null,
      firstTokenMs: 1000,
    })
    timeline.add(turn$(3, T(5), 'a1', 'finish'))
    expect(timeline.turn('a1')).toMatchObject({ endedAt: T(5), latencyMs: 4000 })
  })

  it('starts a turn at its creation time, when it is earlier', () => {
    const timeline = new Timeline()
    timeline.created('a1', T(0))
    timeline.add(turn$(0, T(1), 'a1', 'stream'))
    timeline.add(turn$(1, T(2), 'a1', 'fail'))
    expect(timeline.turn('a1')).toMatchObject({ startedAt: T(0), latencyMs: 2000 })
    timeline.created('a1', T(1))
    expect(timeline.turn('a1').startedAt).toBe(T(0))
  })

  it('ends a turn on finish, fail and cancel only', () => {
    const timeline = new Timeline()
    timeline.add(turn$(0, T(0), 'a1', 'stream'))
    timeline.add(turn$(1, T(1), 'a1', 'requestTool'))
    expect(timeline.turn('a1').endedAt).toBe(null)
    timeline.add(turn$(2, T(4), 'a1', 'cancel'))
    expect(timeline.turn('a1').latencyMs).toBe(4000)
  })

  it('knows nothing of a turn with no event', () => {
    expect(new Timeline().turn('x')).toEqual({
      startedAt: null,
      firstTokenAt: null,
      endedAt: null,
      latencyMs: null,
      firstTokenMs: null,
    })
  })

  it('counts a tool call in its turn, and times the call from run to its end', () => {
    const timeline = new Timeline()
    timeline.add({
      ...envelope(0, T(1)),
      type: 'tool.call',
      toolCall: 'c1',
      turn: 'a1',
      name: 'search',
      arguments: {},
    })
    expect(timeline.turn('a1').startedAt).toBe(T(1))
    timeline.add(call$(1, T(2), 'c1', 'run'))
    expect(timeline.toolCall('c1')).toEqual({ startedAt: T(2), endedAt: null, latencyMs: null })
    timeline.add(call$(2, T(5), 'c1', 'succeed'))
    expect(timeline.toolCall('c1')).toEqual({ startedAt: T(2), endedAt: T(5), latencyMs: 3000 })
  })

  it('times an approved tool call from the approval, not from the request', () => {
    const timeline = new Timeline()
    timeline.add(call$(0, T(1), 'c1', 'requestApproval'))
    timeline.add(call$(1, T(4), 'c1', 'approve'))
    timeline.add(call$(2, T(7), 'c1', 'succeed'))
    expect(timeline.toolCall('c1')).toEqual({ startedAt: T(4), endedAt: T(7), latencyMs: 3000 })
  })

  it('times a tool call with no run event from its first event', () => {
    const timeline = new Timeline()
    timeline.add(call$(0, T(1), 'c2', 'requestApproval'))
    timeline.add(call$(1, T(3), 'c2', 'deny'))
    expect(timeline.toolCall('c2').latencyMs).toBe(2000)
    timeline.add(call$(2, T(1), 'c3', 'fail'))
    expect(timeline.toolCall('c3').latencyMs).toBe(0)
  })

  it('ignores the other events', () => {
    const timeline = new Timeline()
    timeline.add({ ...envelope(0, T(1)), type: 'presence', members: [], holder: null })
    timeline.add({
      ...envelope(1, T(1)),
      type: 'machine',
      machine: 'session',
      id: 's1',
      event: 'stop',
      args: [],
    })
    expect(timeline.turnIds()).toEqual([])
  })
})
