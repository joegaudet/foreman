import { describe, expect, it } from 'vitest'
import { agentsFor } from '../../src/chat/modes.ts'

describe('agentsFor', () => {
  const agents = ['planner', 'coder', 'critic']

  it('gives one agent in the strict mode', () => {
    expect(agentsFor('strict', agents)).toEqual(['planner'])
  })

  it('gives each agent, in order, in the round robin mode', () => {
    expect(agentsFor('round-robin', agents)).toEqual(['planner', 'coder', 'critic'])
  })

  it('gives the first agent (the moderator, or the first holder) in the other modes', () => {
    expect(agentsFor('moderator', agents)).toEqual(['planner'])
    expect(agentsFor('handoff', agents)).toEqual(['planner'])
  })

  it('gives no agent when none is selected', () => {
    expect(agentsFor('round-robin', [])).toEqual([])
  })
})
