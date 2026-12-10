import { describe, expect, it } from 'vitest'
import type { ProviderChunk } from '@foreman-ts/protocol'
import { FakeProvider } from '@foreman-ts/test-support'
import type { Agent, AgentEvent, RunOptions, TurnInput } from '../src/index.ts'
import { LoopAgent, runAgentTurn } from '../src/index.ts'
import type { ContractContext } from '../src/contract.ts'
import { CONTRACT, ScriptedAgent, agentContract, contractScript } from '../src/contract.ts'

/** The answers of the model for each scenario, for the loop agent. */
function loopScript(context: ContractContext): (ProviderChunk[] | (() => ProviderChunk[]))[] {
  switch (context.scenario) {
    case 'text':
      return [FakeProvider.text(CONTRACT.text)]
    case 'history':
      return [FakeProvider.text(CONTRACT.historyText)]
    case 'tool':
      return [
        FakeProvider.toolCall(CONTRACT.toolName, CONTRACT.toolArguments, 'call-1'),
        FakeProvider.text(CONTRACT.toolText),
      ]
    case 'approval':
      return [
        FakeProvider.toolCall(CONTRACT.toolName, CONTRACT.toolArguments, 'call-1'),
        FakeProvider.text(CONTRACT.deniedText),
      ]
    case 'error':
      return [FakeProvider.error(CONTRACT.error)]
    case 'cancel':
      return [[{ type: 'text-delta', text: 'Wait' }]]
  }
}

/** A provider that hangs after its chunks until the signal aborts (the cancel scenario). */
function loopAgent(context: ContractContext): Agent {
  const fake = new FakeProvider(loopScript(context))
  return new LoopAgent({
    name: 'loop',
    model: 'fake',
    tools: context.tools,
    provider: {
      name: 'fake',
      async *stream(request, options = {}) {
        yield* fake.stream(request, options)
        if (context.scenario === 'cancel')
          await new Promise((_resolve, reject) =>
            options.signal?.addEventListener('abort', () => reject(options.signal?.reason)),
          )
      },
    },
  })
}

describe('agentContract', () => {
  describe('LoopAgent with FakeProvider', () => {
    for (const c of agentContract({
      create: loopAgent,
      scenarios: ['text', 'history', 'tool', 'error', 'cancel', 'approval'],
    }))
      it(c.name, c.run)
  })

  describe('ScriptedAgent', () => {
    for (const c of agentContract({
      create: context => {
        const agent = new ScriptedAgent('scripted', [contractScript(context.scenario)], {
          tools: context.tools,
        })
        return { agent, received: () => agent.received }
      },
      scenarios: ['text', 'history', 'tool', 'error', 'cancel', 'approval'],
    }))
      it(c.name, c.run)
  })

  it('runs the required scenarios by default', () => {
    const names = agentContract({ create: loopAgent }).map(c => c.name)
    expect(names).toHaveLength(5)
    expect(names.some(name => name.includes('approval'))).toBe(false)
  })

  const caseOf = (create: (context: ContractContext) => Agent, scenario: string) => {
    const found = agentContract({ create, timeoutMs: 200 }).find(c => c.name.startsWith(scenario))
    if (!found) throw new Error(`no case ${scenario}`)
    return found
  }

  it('fails an agent that does not drive the turn machine of the caller', async () => {
    const agent: Agent = {
      name: 'own-machine',
      run: (input: TurnInput, options: RunOptions = {}) =>
        runAgentTurn(input, { ...options, turn: undefined }, {}, async function* (t) {
          yield* t.text(CONTRACT.text)
        }),
    }
    await expect(caseOf(() => agent, 'text').run()).rejects.toThrow(/turn machine of the caller/)
  })

  it('fails an agent that does not end with done', async () => {
    const agent: Agent = {
      name: 'no-done',
      async *run(): AsyncGenerator<AgentEvent> {
        yield { type: 'text-delta', message: 't-m1', text: CONTRACT.text }
      },
    }
    await expect(caseOf(() => agent, 'text').run()).rejects.toThrow(/done/)
  })

  it('fails an agent that throws on a remote error', async () => {
    const agent: Agent = {
      name: 'throws',
      async *run(): AsyncGenerator<AgentEvent> {
        yield* []
        throw new Error(CONTRACT.error)
      },
    }
    await expect(caseOf(() => agent, 'error').run()).rejects.toThrow(/threw/)
  })

  it('fails an agent that does not stop when the signal aborts', async () => {
    const agent: Agent = {
      name: 'deaf',
      async *run(input: TurnInput): AsyncGenerator<AgentEvent> {
        yield { type: 'text-delta', message: `${input.turnId}-m1`, text: 'Wait' }
        await new Promise(resolve => setTimeout(resolve, 1000))
      },
    }
    await expect(caseOf(() => agent, 'cancel').run()).rejects.toThrow(/did not stop/)
  })

  it('fails an agent whose text does not match its message', async () => {
    const agent: Agent = {
      name: 'lost-text',
      run: (input, options) =>
        runAgentTurn(input, options ?? {}, {}, async function* (t) {
          yield* t.text('Hello from')
          yield { type: 'text-delta', message: `${input.turnId}-m1`, text: ' nowhere.' }
        }),
    }
    await expect(caseOf(() => agent, 'text').run()).rejects.toThrow(/text-delta/)
  })
})
