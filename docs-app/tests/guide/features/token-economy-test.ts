// The samples of features/token-economy.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { Budget, LoopAgent, MemoryOutputStore, providerSummarizer } from '@foreman-ts/core'
import { FakeProvider } from '@foreman-ts/test-support'
import { runTurn, turnOf, value } from 'docs-app/tests/helpers/values'

const usage = { inputTokens: 1000, outputTokens: 100 }

module('Guide | features/token-economy', function () {
  test('the cost of a turn comes from MODEL_PRICES', async function () {
    const provider = new FakeProvider([FakeProvider.text('Hi.', { usage })])
    const agent = new LoopAgent({ name: 'helper', provider, model: 'claude-haiku-4-5' })
    // 1000 input tokens at 1 USD and 100 output tokens at 5 USD for one million.
    const turn = turnOf(agent.run({ turnId: 't1', history: [] }))
    await turn.costUsd.should.above(0.00149)
    await turn.costUsd.should.below(0.00151)
  })

  test('a price of your own', async function () {
    const provider = new FakeProvider([FakeProvider.text('Hi.', { usage })])
    const config = { name: 'helper', provider, model: 'my-proxy/haiku' }

    const agent = new LoopAgent({ ...config, price: { input: 2, output: 10, cacheRead: 0.2 } })

    const turn = turnOf(agent.run({ turnId: 't1', history: [] }))
    await turn.costUsd.should.above(0.00299)
    await turn.costUsd.should.below(0.00301)
  })

  test('a budget stops the run before the next step', async function () {
    const provider = new FakeProvider([FakeProvider.text('Hi.', { usage })])
    const config = { name: 'helper', provider, model: 'claude-haiku-4-5' }
    const stored = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 2,
      steps: 9,
    }

    const session = new Budget({ scope: 'session', maxCostUsd: 2, used: stored })
    const agent = new LoopAgent({ ...config, budgets: [session] })

    const run = await runTurn(agent.run({ turnId: 't1', history: [] }))
    await value(() => run.result.state).read.should.equal('error')
    await value(() => run.result.error).read.should.equal('The budget is exceeded: maxCostUsd.')
  })

  test('rolling summaries', async function () {
    const provider = new FakeProvider([FakeProvider.text('Hi.')])
    const cheapProvider = new FakeProvider([])
    const config = { name: 'helper', provider, model: 'claude-sonnet-4-6' }

    const agent = new LoopAgent({
      ...config,
      summary: {
        thresholdTokens: 24_000,
        keepTokens: 8_000,
        summarize: providerSummarizer(cheapProvider, { model: 'claude-haiku-4-5' }),
      },
    })

    await turnOf(agent.run({ turnId: 't1', history: [] })).text.should.equal('Hi.')
  })

  test('trimmed tool output', async function () {
    const provider = new FakeProvider([
      FakeProvider.toolCall('read', {}),
      FakeProvider.text('Done.'),
    ])
    const tools = [
      { name: 'read', description: 'Reads a file.', inputSchema: {}, run: () => 'x'.repeat(9000) },
    ]
    const config = { name: 'helper', provider, model: 'claude-sonnet-4-6', tools }

    const agent = new LoopAgent({
      ...config,
      trim: { limit: 8000, store: new MemoryOutputStore() },
    })

    const run = await runTurn(agent.run({ turnId: 't1', history: [] }))
    const result = run.result.messages[1]?.message.content[0]
    await value(() =>
      result?.type === 'tool-result' ? result.result.length : 0,
    ).read.should.below(9000)
  })
})
