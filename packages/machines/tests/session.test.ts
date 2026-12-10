import { describe, expect, it } from 'vitest'
import { SessionMachine, SessionStates } from '../src/index.ts'

const inState = (m: SessionMachine, state: SessionStates) => expect(m.matches(state)).toBe(true)

describe('SessionMachine', () => {
  it('starts idle, in strict mode, with no holder', () => {
    const m = new SessionMachine()
    inState(m, SessionStates.Idle)
    expect(m.mode).toBe('strict')
    expect(m.holder).toBeNull()
  })

  it('gives the turn to a user, and back', () => {
    const m = new SessionMachine()
    m.claim('u1')
    inState(m, SessionStates.UserTurn)
    expect(m.holder).toBe('u1')
    m.release()
    inState(m, SessionStates.Idle)
    expect(m.holder).toBeNull()
  })

  it('gives the turn to the agents in order, then goes idle (round robin)', () => {
    const m = new SessionMachine()
    m.setMode('round-robin')
    m.claim('u1')
    m.submit(['agent-a', 'agent-b'])
    inState(m, SessionStates.AgentTurn)
    expect(m.holder).toBe('agent-a')
    m.agentDone()
    inState(m, SessionStates.AgentTurn)
    expect(m.holder).toBe('agent-b')
    m.agentDone()
    inState(m, SessionStates.Idle)
    expect(m.holder).toBeNull()
    expect(m.queue).toEqual([])
  })

  it('lets a moderator hand the turn to another agent', () => {
    const m = new SessionMachine()
    m.setMode('moderator')
    m.submit(['moderator'])
    m.handOff('agent-b')
    inState(m, SessionStates.Handoff)
    expect(m.handoffTo).toBe('agent-b')
    m.acceptHandoff()
    inState(m, SessionStates.AgentTurn)
    expect(m.holder).toBe('agent-b')
    m.agentDone()
    inState(m, SessionStates.Idle)
  })

  it('refuses a handoff in strict mode', () => {
    const m = new SessionMachine()
    m.submit(['agent-a'])
    expect(m.can['handOff']).toBe(false)
  })

  it('stops the agents, with the `stop` event', () => {
    const m = new SessionMachine()
    m.submit(['agent-a', 'agent-b'])
    m.send('stop')
    inState(m, SessionStates.Idle)
    expect(m.queue).toEqual([])
  })

  it('changes the mode only when idle', () => {
    const m = new SessionMachine()
    m.submit(['agent-a'])
    expect(m.can['setMode']).toBe(false)
  })

  it('pauses, resumes and closes', () => {
    const m = new SessionMachine()
    m.pause()
    inState(m, SessionStates.Paused)
    m.resume()
    inState(m, SessionStates.Idle)
    m.close()
    inState(m, SessionStates.Closed)
    expect(m.status).toBe('done')
  })
})
