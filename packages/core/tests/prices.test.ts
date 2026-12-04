import { describe, expect, it } from 'vitest'
import { FakeProvider } from '@foreman-ts/test-support'
import type { ProviderMessage } from '@foreman-ts/protocol'
import type { AgentEvent } from '../src/index.ts'
import { MODEL_PRICES, costOf, priceOf, runTurn } from '../src/index.ts'

const user = (text: string): ProviderMessage => ({
  role: 'user',
  content: [{ type: 'text', text }],
})

describe('priceOf', () => {
  it('gives the price of a model id in the table', () => {
    expect(priceOf('claude-opus-5-5')).toEqual({
      input: 4,
      output: 20,
      cacheRead: 0.2,
      cacheWrite: 5,
    })
  })

  it('gives the longest id of the table that the model id contains', () => {
    expect(priceOf('claude-opus-5')).toEqual(MODEL_PRICES['claude-opus-5'])
    expect(priceOf('anthropic.claude-opus-5-5')).toEqual(MODEL_PRICES['claude-opus-5-5'])
    expect(priceOf('claude-sonnet-4-6-20260101')).toEqual(MODEL_PRICES['claude-sonnet-4-6'])
    expect(priceOf('claude-opus-5-5@20260401')).toEqual(MODEL_PRICES['claude-opus-5-5'])
  })

  it('does not match a part of a longer number', () => {
    expect(priceOf('claude-opus-4-80')).toBeNull()
    expect(priceOf('xclaude-opus-5')).toBeNull()
  })

  it('gives null for an unknown model', () => {
    expect(priceOf('fake')).toBeNull()
    expect(priceOf('')).toBeNull()
  })

  it('uses the table of the host', () => {
    const table = { 'my-model': { input: 1, output: 2 } }
    expect(priceOf('my-model', table)).toEqual({ input: 1, output: 2 })
    expect(priceOf('claude-opus-5-5', table)).toBeNull()
  })
})

describe('the default price of the loop agent', () => {
  it('uses the table when the config has no price', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('Hi', { usage: { inputTokens: 1000, outputTokens: 100 } }),
    ])
    const events: AgentEvent[] = []
    for await (const event of runTurn(
      { name: 'a', provider, model: 'claude-haiku-4-5' },
      { turnId: 't1', history: [user('x')] },
    ))
      events.push(event)
    const price = priceOf('claude-haiku-4-5')
    if (price === null) throw new Error('no price for claude-haiku-4-5')
    const expected = costOf(price, {
      inputTokens: 1000,
      outputTokens: 100,
    })
    expect(expected).toBeGreaterThan(0)
    expect(events.find(event => event.type === 'usage')).toMatchObject({ costUsd: expected })
  })

  it('gives no cost when the price is null', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('Hi', { usage: { inputTokens: 1000, outputTokens: 100 } }),
    ])
    const events: AgentEvent[] = []
    for await (const event of runTurn(
      { name: 'a', provider, model: 'claude-haiku-4-5', price: null },
      { turnId: 't1', history: [user('x')] },
    ))
      events.push(event)
    expect(events.find(event => event.type === 'usage')).toMatchObject({ costUsd: 0 })
  })
})
