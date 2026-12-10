import { describe, expect, it } from 'vitest'
import { FakeProvider } from '@foreman-ts/test-support'
import type { ProviderMessage } from '@foreman-ts/protocol'
import type { AgentEvent } from '../src/index.ts'
import { HOSTED_MODEL_PRICES, MODEL_PRICES, costOf, priceOf, runTurn } from '../src/index.ts'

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

describe('the OpenAI prices', () => {
  it('has the list prices of OpenAI, with the cache read price', () => {
    expect(priceOf('gpt-5.4')).toEqual({ input: 2.5, output: 15, cacheRead: 0.25 })
    expect(priceOf('gpt-4.1-mini')).toEqual({ input: 0.4, output: 1.6, cacheRead: 0.1 })
    expect(priceOf('gpt-5-mini-2025-08-07')).toEqual(MODEL_PRICES['gpt-5-mini'])
    expect(priceOf('gpt-6.2-astra')).toEqual({ input: 8, output: 40, cacheRead: 0.4 })
    expect(priceOf('gpt-6-luna')).toEqual({ input: 0.1, output: 0.5, cacheRead: 0.01 })
  })

  it('counts the cached tokens one time: they are in the input tokens of OpenAI', () => {
    const price = priceOf('gpt-4.1')
    if (price === null) throw new Error('no price for gpt-4.1')
    // 1M prompt tokens, of which 400K came from the cache, and no output.
    expect(
      costOf(price, { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 400_000 }),
    ).toBe(0.6 * 2 + 0.4 * 0.5)
  })

  it('does not give the price of gpt-5 to another version of it', () => {
    expect(priceOf('gpt-5.3')).toBeNull()
    expect(priceOf('gpt-5.4-turbo')).toEqual(MODEL_PRICES['gpt-5.4'])
  })
})

describe('the prices of hosted open models', () => {
  it('has one table for each host, because the same model id has other prices on each host', () => {
    expect(priceOf('openai/gpt-oss-120b', HOSTED_MODEL_PRICES.groq)).toEqual({
      input: 0.33,
      output: 0.71,
    })
    expect(
      priceOf('accounts/fireworks/models/gpt-oss-120b', HOSTED_MODEL_PRICES.fireworks),
    ).toEqual({ input: 0.15, output: 0.6, cacheRead: 0.015 })
    expect(priceOf('openai/gpt-oss-120b')).toBeNull()
  })

  it('the loop agent uses the table of the host that is the name of its provider', async () => {
    const answer = () =>
      FakeProvider.text('Hi', { usage: { inputTokens: 1_000_000, outputTokens: 0 } })
    const cost = async (name: string) => {
      const fake = new FakeProvider([answer()])
      const provider = { name, stream: fake.stream.bind(fake) }
      for await (const event of runTurn(
        { name: 'a', provider, model: 'openai/gpt-oss-120b' },
        { turnId: 't1', history: [user('x')] },
      ))
        if (event.type === 'usage') return event.costUsd
      return -1
    }
    expect(await cost('groq')).toBe(0.33)
    expect(await cost('fireworks')).toBe(0)
    expect(await cost('openrouter')).toBe(0)
    expect(await cost('constructor')).toBe(0)
  })
})
