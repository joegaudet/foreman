// The samples of features/safety.md that run in Chrome (ADR 0181). The server samples are in
// safety.node.mts.
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { Budget, LoopAgent, decideApproval } from '@foreman-ts/core'
import type { Tool } from '@foreman-ts/core'
import { FakeProvider } from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { turnOf, value } from 'docs-app/tests/helpers/values'

module('Guide | safety', function (hooks) {
  setupRenderingTest(hooks)

  test('the argument rules of a tool change its policy', async function () {
    const removed: string[] = []
    const remove = async (path: string) => {
      removed.push(path)
      return path
    }

    const deleteFile: Tool = {
      name: 'delete_file',
      description: 'Deletes a file.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' } } },
      approval: {
        policy: 'ask',
        rules: [
          { argument: 'path', prefix: '/tmp/', policy: 'auto' },
          { argument: 'path', pattern: '^/etc/', policy: 'deny' },
        ],
      },
      run: async ({ path }) => remove(String(path)),
    }

    const policy = (path: string) => decideApproval(deleteFile.approval, { path }).policy
    await value(() => policy('/tmp/a.txt')).read.should.equal('auto')
    await value(() => policy('/etc/hosts')).read.should.equal('deny')
    await value(() => policy('/home/ana/a.txt')).read.should.equal('ask')

    const provider = new FakeProvider([
      FakeProvider.toolCall('delete_file', { path: '/etc/hosts' }),
      FakeProvider.text('I cannot delete it.'),
    ])
    const agent = new LoopAgent({ name: 'helper', provider, model: 'test', tools: [deleteFile] })
    await turnOf(agent.run({ turnId: 't1', history: [] })).state.should.equal('done')
    await value(() => removed).read.should.eql([])
  })

  test('a budget stops a turn', async function () {
    const provider = new FakeProvider([FakeProvider.text('Done.')])
    const config = { name: 'helper', provider, model: 'test' }

    const agent = new LoopAgent({
      ...config,
      budgets: [
        new Budget({ maxInputTokens: 200_000, maxCostUsd: 2, maxSteps: 20, timeoutMs: 120_000 }),
      ],
    })

    await turnOf(agent.run({ turnId: 't1', history: [] })).text.should.equal('Done.')

    const spent = new LoopAgent({ ...config, budgets: [new Budget({ maxSteps: 0 })] })
    await turnOf(spent.run({ turnId: 't2', history: [] })).text.should.equal('')
  })
})
