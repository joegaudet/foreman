// The samples of features/agents-and-providers.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { Budget, LoopAgent, MemoryOutputStore } from '@foreman-ts/core'
import { runAgentTurn } from '@foreman-ts/core'
import type { Agent, RunOptions, TurnInput } from '@foreman-ts/core'
import { FakeProvider } from '@foreman-ts/test-support'
import { turnOf } from 'docs-app/tests/helpers/values'

module('Guide | features/agents-and-providers', function () {
  test('a loop agent', async function () {
    const provider = new FakeProvider([
      FakeProvider.toolCall('search', { q: 'Halifax' }),
      FakeProvider.text('Halifax is in Nova Scotia.'),
    ])
    const find = (q: string) => ({ place: q, province: 'Nova Scotia' })

    const agent = new LoopAgent({
      name: 'helper',
      provider,
      model: 'claude-sonnet-4-6',
      instructions: 'You help with maps.',
      tools: [
        {
          name: 'search',
          description: 'Finds a place.',
          inputSchema: { type: 'object', properties: { q: { type: 'string' } } },
          approval: 'auto',
          run: async ({ q }) => find(String(q)),
        },
      ],
      trim: { limit: 8000, store: new MemoryOutputStore() },
      budgets: [new Budget({ maxSteps: 20, maxCostUsd: 1, timeoutMs: 120_000 })],
    })

    const turn = turnOf(agent.run({ turnId: 't1', history: [] }))
    await turn.toolCalls.should.eql(['search'])
    await turn.text.should.equal('Halifax is in Nova Scotia.')
    await turn.state.should.equal('done')
  })

  test('an adapter', async function () {
    class EchoAgent implements Agent {
      readonly name = 'echo'
      run(input: TurnInput, options: RunOptions = {}) {
        return runAgentTurn(input, options, {}, async function* (turn) {
          yield* turn.text('You said: ')
          yield* turn.usage({ inputTokens: 10, outputTokens: 4 })
        })
      }
    }

    const turn = turnOf(new EchoAgent().run({ turnId: 't1', history: [] }))
    await turn.text.should.equal('You said: ')
    await turn.state.should.equal('done')
  })
})
