import { describe, expect, it } from 'vitest'
import { LoopAgent } from '@foreman-ts/core'
import { FakeProvider } from '@foreman-ts/test-support'
import { CostTracker } from '../src/index.ts'
import type { CostEntry } from '../src/index.ts'
import { agentTurn, fakeRunner, send, testServer } from './helpers.ts'

const entry = (overrides: Partial<CostEntry>): CostEntry => ({
  session: 's1',
  turn: 't1',
  agent: 'a1',
  user: 'alice',
  model: 'm',
  usage: { inputTokens: 10, outputTokens: 2 },
  costUsd: 0.5,
  ...overrides,
})

describe('CostTracker', () => {
  it('adds the totals of each session, user, agent and turn', () => {
    const costs = new CostTracker()
    costs.add(entry({}))
    costs.add(entry({ turn: 't2', usage: { inputTokens: 5, outputTokens: 1, cacheReadTokens: 3 } }))
    costs.add(entry({ session: 's2', turn: 't3', user: 'bob', agent: 'a2', costUsd: 0.25 }))
    expect(costs.session('s1')).toEqual({
      inputTokens: 15,
      outputTokens: 3,
      cacheReadTokens: 3,
      cacheWriteTokens: 0,
      costUsd: 1,
      requests: 2,
    })
    expect(costs.user('alice').costUsd).toBe(1)
    expect(costs.user('bob').costUsd).toBe(0.25)
    expect(costs.agent('a2').requests).toBe(1)
    expect(costs.turn('t2').inputTokens).toBe(5)
    expect(costs.total().costUsd).toBe(1.25)
  })

  it('gives zero totals for an unknown id', () => {
    expect(new CostTracker().session('none')).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0,
      requests: 0,
    })
  })

  it('gives each entry to the listener of the host', () => {
    const seen: CostEntry[] = []
    const costs = new CostTracker({ onCost: cost => seen.push(cost) })
    costs.add(entry({}))
    expect(seen).toEqual([entry({})])
  })

  it('forgets a session', () => {
    const costs = new CostTracker()
    costs.add(entry({}))
    costs.forgetSession('s1')
    expect(costs.session('s1').requests).toBe(0)
    expect(costs.turn('t1').requests).toBe(0)
    expect(costs.user('alice').requests).toBe(1)
  })
})

describe('the cost of the agent turns of the server', () => {
  it('tracks the usage of a core agent by session, user and agent', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('Hi', { usage: { inputTokens: 1000, outputTokens: 100 } }),
    ])
    const server = testServer({
      agents: agent =>
        new LoopAgent({
          name: agent.attributes.name,
          provider,
          model: 'm',
          price: { input: 1, output: 10 },
        }),
    })
    const { session, turn, agent } = await agentTurn(server)
    await server.runtime.settled(turn)
    const cost = (1000 * 1 + 100 * 10) / 1e6
    expect(server.costs.session(session)).toMatchObject({
      inputTokens: 1000,
      outputTokens: 100,
      costUsd: cost,
      requests: 1,
    })
    expect(server.costs.user('alice').costUsd).toBe(cost)
    expect(server.costs.agent(agent).costUsd).toBe(cost)
    expect(server.costs.turn(turn).costUsd).toBe(cost)
  })

  it('tracks the usage of the runTurn seam, with the price table when the run gives no cost', async () => {
    const server = testServer({
      prices: { small: { input: 2, output: 4 } },
      runTurn: async run => {
        await run.addUsage({ inputTokens: 1000, outputTokens: 500 })
      },
    })
    const agent = (
      (
        await send(server, 'POST', '/foreman/agents', {
          body: {
            data: { type: 'agent', attributes: { name: 'S', kind: 'loop', model: 'small' } },
          },
        })
      ).body as { data: { id: string } }
    ).data.id
    const { session, turn } = await agentTurn(server, { agent })
    await server.runtime.settled(turn)
    const cost = (1000 * 2 + 500 * 4) / 1e6
    expect(server.costs.session(session).costUsd).toBe(cost)
    const record = (await send(server, 'GET', `/foreman/turns/${turn}`)).body
    expect(record).toMatchObject({ data: { attributes: { costUsd: cost } } })
  })

  it('keeps the cost that the run gives', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('Hi', { usage: { inputTokens: 10, outputTokens: 2 } }),
    ])
    const server = testServer({ runTurn: fakeRunner(provider) })
    const { session, turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect(server.costs.session(session).costUsd).toBe(0.01)
    expect(server.costs.user('alice').costUsd).toBe(0.01)
  })

  it('uses the tracker of the host', async () => {
    const costs = new CostTracker()
    const server = testServer({ costs })
    expect(server.costs).toBe(costs)
  })
})
