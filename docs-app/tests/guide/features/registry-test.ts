// The samples of features/registry.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { MemoryRecordStore, Registry } from '@foreman-ts/registry'
import { value } from 'docs-app/tests/helpers/values'

module('Guide | features/registry', function () {
  test('the registry keeps tools and providers', async function () {
    const registry = new Registry({ store: new MemoryRecordStore() })

    await registry.create('tool', {
      data: { type: 'tool', attributes: { name: 'search', approval: 'auto' } },
    })
    await registry.create('provider', {
      data: {
        type: 'provider',
        attributes: { name: 'Claude', kind: 'anthropic', credentialRef: 'vault:anthropic' },
      },
    })
    const tool = await registry.findByName('tool', 'search')
    await value(() => tool?.attributes.approval).read.should.equal('auto')
    await value(async () => {
      try {
        await registry.create('provider', {
          data: {
            type: 'provider',
            attributes: { name: 'Raw', kind: 'anthropic', credentialRef: 'sk-ant-123' },
          },
        })
        return 'created'
      } catch (error) {
        return (error as { code?: string }).code
      }
    }).read.should.equal('invalid')
  })
})
