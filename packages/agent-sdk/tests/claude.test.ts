import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Options, SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ProviderMessage } from '@foreman-ts/protocol'
import type { AgentEvent, TurnResult } from '@foreman-ts/core'
import type { ContractContext, ContractSubject } from '@foreman-ts/core/contract'
import { agentContract } from '@foreman-ts/core/contract'
import { ClaudeAgent } from '../src/claude.ts'
import type { ClaudeQuery } from '../src/claude.ts'

/** The SDK messages of a recording: one JSON message on each line. */
function recording(name: string): SDKMessage[] {
  return readFileSync(new URL(`../recordings/claude/${name}.jsonl`, import.meta.url), 'utf8')
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => JSON.parse(line) as SDKMessage)
}

/** A fake `query` that plays a recording, and keeps each call. */
function fakeQuery(name: string, options: { hold?: boolean } = {}) {
  const calls: { prompt: string; options: Options }[] = []
  const query: ClaudeQuery = params => {
    const prompt = typeof params.prompt === 'string' ? params.prompt : ''
    calls.push({ prompt, options: params.options ?? {} })
    const signal = params.options?.abortController?.signal
    return (async function* () {
      for (const message of recording(name)) {
        await Promise.resolve()
        yield message
      }
      if (options.hold)
        await new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(new Error('Claude Code process aborted by user')),
          )
        })
    })()
  }
  return { query, calls }
}

function subject(context: ContractContext): ContractSubject {
  const fake = fakeQuery(context.scenario, { hold: context.scenario === 'cancel' })
  const agent = new ClaudeAgent({ name: 'claude', query: fake.query })
  return { agent, received: () => fake.calls.map(call => call.prompt) }
}

async function collect(events: AsyncIterable<AgentEvent>) {
  const all: AgentEvent[] = []
  for await (const event of events) all.push(event)
  const last = all.at(-1)
  if (last?.type !== 'done') throw new Error('no done')
  return { events: all, result: last.result as TurnResult }
}

const user = (text: string): ProviderMessage => ({
  role: 'user',
  content: [{ type: 'text', text }],
})

describe('ClaudeAgent', () => {
  describe('the agent contract suite', () => {
    for (const c of agentContract({ create: subject })) it(c.name, c.run)
  })

  it('gives the text of the stream events one time', async () => {
    const fake = fakeQuery('text')
    const agent = new ClaudeAgent({ name: 'claude', query: fake.query })
    const { events } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(events.flatMap(e => (e.type === 'text-delta' ? [e.text] : []))).toEqual([
      'Hello ',
      'from the agent.',
    ])
  })

  it('gives the usage and the cost of the result', async () => {
    const fake = fakeQuery('text')
    const agent = new ClaudeAgent({ name: 'claude', query: fake.query })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.usage).toEqual({
      inputTokens: 34,
      outputTokens: 5,
      cacheReadTokens: 20,
      cacheWriteTokens: 4,
    })
    expect(result.costUsd).toBe(0.0012)
  })

  it('skips the messages of subagents', async () => {
    const fake = fakeQuery('tool')
    const agent = new ClaudeAgent({ name: 'claude', query: fake.query })
    const { events } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(
      events.filter(e => e.type === 'tool-call').map(e => e.type === 'tool-call' && e.name),
    ).toEqual(['lookup'])
  })

  it('sends the options, the abort controller and the earlier history as a transcript', async () => {
    const fake = fakeQuery('history')
    const agent = new ClaudeAgent({
      name: 'claude',
      query: fake.query,
      options: { model: 'claude-sonnet-4-5', cwd: '/work' },
    })
    await collect(
      agent.run({
        turnId: 't1',
        history: [
          user('My name is Ada.'),
          { role: 'assistant', content: [{ type: 'text', text: 'Hello, Ada.' }] },
          user('What is my name?'),
        ],
      }),
    )
    const call = fake.calls[0]
    expect(call.options).toMatchObject({
      model: 'claude-sonnet-4-5',
      cwd: '/work',
      includePartialMessages: true,
    })
    expect(call.options.abortController).toBeInstanceOf(AbortController)
    expect(call.prompt).toBe(
      'The conversation so far:\n\nUser: My name is Ada.\n\nAssistant: Hello, Ada.\n\nWhat is my name?',
    )
  })

  it('aborts the query when the turn stops', async () => {
    const fake = fakeQuery('cancel', { hold: true })
    const agent = new ClaudeAgent({ name: 'claude', query: fake.query })
    const controller = new AbortController()
    for await (const event of agent.run(
      { turnId: 't1', history: [user('Hi')] },
      { signal: controller.signal },
    ))
      if (event.type === 'text-delta') controller.abort()
    expect(fake.calls[0].options.abortController?.signal.aborted).toBe(true)
  })
})
