import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import type { ProviderMessage } from '@foreman-ts/protocol'
import type { AgentEvent, TurnResult } from '@foreman-ts/core'
import { agentContract } from '@foreman-ts/core/contract'
import { AcpAgent, StdioAgent } from '../src/index.ts'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

/** An ACP agent on the fake CLI agent, for one scenario. */
const acpAgent = (
  scenario: string,
  stderr?: (text: string) => void,
  extra: { keepSession?: boolean } = {},
) =>
  new AcpAgent({
    name: 'fake-acp',
    command: process.execPath,
    args: [fixture('acp-agent.ts'), scenario],
    cwd: tmpdir(),
    ...(stderr ? { stderr } : {}),
    ...extra,
  })

const keep = { keepSession: true }

const stdioAgent = (scenario: string, extra: { promptArgs?: (prompt: string) => string[] } = {}) =>
  new StdioAgent({
    name: 'fake-stdio',
    command: process.execPath,
    args: [fixture('stdio-agent.ts'), scenario],
    ...extra,
  })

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

describe('AcpAgent', () => {
  describe('the agent contract suite', () => {
    for (const c of agentContract({
      create: context => {
        const agent = acpAgent(context.scenario)
        return { agent, dispose: () => agent.close() }
      },
      scenarios: ['text', 'history', 'tool', 'error', 'cancel', 'approval'],
      timeoutMs: 10_000,
    }))
      it(c.name, c.run, 15_000)
  })

  it('makes a session in the working folder', async () => {
    let stderr = ''
    await collect(
      acpAgent('text', text => (stderr += text)).run({ turnId: 't1', history: [user('Hi')] }),
    )
    expect(stderr).toContain(`session cwd=${tmpdir()}`)
  })

  it('sends session/cancel when the turn stops', async () => {
    let stderr = ''
    const agent = acpAgent('cancel', text => (stderr += text))
    const controller = new AbortController()
    for await (const event of agent.run(
      { turnId: 't1', history: [user('Hi')] },
      { signal: controller.signal },
    ))
      if (event.type === 'text-delta') controller.abort()
    await expect.poll(() => stderr, { timeout: 5000 }).toContain('cancel received')
  })

  it('lets a person approve a permission request', async () => {
    const { events, result } = await collect(
      acpAgent('approval').run(
        { turnId: 't1', history: [user('Hi')] },
        { approve: async () => ({ approved: true }) },
      ),
    )
    expect(result.state).toBe('done')
    expect(
      events.some(e => e.type === 'machine' && e.machine === 'tool-call' && e.event === 'approve'),
    ).toBe(true)
    expect(result.messages.at(-1)?.message.content).toEqual([
      { type: 'text', text: 'The call was allowed.' },
    ])
  })

  it('keeps the session open between turns, and sends only the new message', async () => {
    let stderr = ''
    const agent = acpAgent('session', text => (stderr += text), keep)
    const first = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    const second = await collect(
      agent.run({
        turnId: 't2',
        history: [
          user('Hi'),
          { role: 'assistant', content: [{ type: 'text', text: 'Prompt 1: Hi' }] },
          user('Again'),
        ],
      }),
    )
    expect(first.result.messages[0].message.content).toEqual([
      { type: 'text', text: 'Prompt 1: Hi' },
    ])
    expect(second.result.messages[0].message.content).toEqual([
      { type: 'text', text: 'Prompt 2: Again' },
    ])
    expect(stderr.match(/session cwd=/g)).toHaveLength(1)
    await agent.close()
    await expect.poll(() => stderr, { timeout: 5000 }).toContain('stdin closed')
  })

  it('starts a new session for each turn by default, and stops the process after it', async () => {
    let stderr = ''
    const agent = acpAgent('session', text => (stderr += text))
    await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    // "Prompt 1" in the second turn shows a new process: the fake counts the prompts it got.
    const second = await collect(
      agent.run({
        turnId: 't2',
        history: [
          user('Hi'),
          { role: 'assistant', content: [{ type: 'text', text: 'Prompt 1: Hi' }] },
          user('Again'),
        ],
      }),
    )
    expect(stderr.match(/session cwd=/g)).toHaveLength(2)
    expect(second.result.messages[0].message.content).toEqual([
      {
        type: 'text',
        text: 'Prompt 1: The conversation so far:\n\nUser: Hi\n\nAssistant: Prompt 1: Hi\n\nAgain',
      },
    ])
  })

  it('closes the session when the turn stops, and the next turn makes a new one', async () => {
    let stderr = ''
    const agent = acpAgent('cancel', text => (stderr += text), keep)
    const controller = new AbortController()
    for await (const event of agent.run(
      { turnId: 't1', history: [user('Hi')] },
      { signal: controller.signal },
    ))
      if (event.type === 'text-delta') controller.abort()
    await expect.poll(() => stderr, { timeout: 5000 }).toContain('stdin closed')
    const second = new AbortController()
    for await (const event of agent.run(
      { turnId: 't2', history: [user('Hi')] },
      { signal: second.signal },
    ))
      if (event.type === 'text-delta') second.abort()
    await expect.poll(() => stderr.match(/session cwd=/g)?.length, { timeout: 5000 }).toBe(2)
    await agent.close()
  })

  it('fails the turn when the command does not start', async () => {
    const agent = new AcpAgent({ name: 'missing', command: '/no/such/command' })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.state).toBe('error')
    expect(result.error).toContain('/no/such/command')
  })
})

describe('StdioAgent', () => {
  describe('the agent contract suite', () => {
    for (const c of agentContract({
      create: context => stdioAgent(context.scenario),
      // Plain stdio gives only text: it has no tool calls.
      scenarios: ['text', 'history', 'error', 'cancel'],
      timeoutMs: 10_000,
    }))
      it(c.name, c.run, 15_000)
  })

  it('gives the prompt as an argument', async () => {
    const agent = stdioAgent('history', { promptArgs: prompt => ['--prompt', prompt] })
    const { result } = await collect(
      agent.run({
        turnId: 't1',
        history: [
          user('My name is Ada.'),
          { role: 'assistant', content: [{ type: 'text', text: 'Hello, Ada.' }] },
          user('What is my name?'),
        ],
      }),
    )
    expect(result.messages[0].message.content).toEqual([
      { type: 'text', text: 'Your name is Ada.\n' },
    ])
  })

  it('gives the exit code and stderr of a failed command', async () => {
    const { result } = await collect(
      stdioAgent('error').run({ turnId: 't1', history: [user('Hi')] }),
    )
    expect(result.error).toBe('The command stopped with the code 2: The remote agent failed.')
  })
})
