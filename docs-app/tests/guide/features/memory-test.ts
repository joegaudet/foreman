// The samples of features/memory.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { LoopAgent } from '@foreman-ts/core'
import type { AgentEvent } from '@foreman-ts/core'
import { HashEmbedder, InMemoryMemoryStore } from '@foreman-ts/memory'
import { providerEmbedder, recallTool, rememberTool, withMemory } from '@foreman-ts/memory'
import { OpenAIProvider } from '@foreman-ts/provider-openai'
import { FakeProvider, RecordedFetch } from '@foreman-ts/test-support'
import { value } from 'docs-app/tests/helpers/values'

/** An embeddings answer of OpenAI with one vector of `size` numbers. */
const vectors = (size: number, at: number) =>
  JSON.stringify({
    data: [{ index: 0, embedding: Array.from({ length: size }, (_, i) => (i === at ? 1 : 0)) }],
  })

module('Guide | features/memory', function () {
  test('an embedder on the embeddings API of a provider', async function () {
    const apiKey = 'sk-test'
    const recorded = new RecordedFetch([{ body: vectors(512, 3) }, { body: vectors(512, 3) }])

    const embedder = providerEmbedder({
      provider: new OpenAIProvider({ apiKey, fetch: recorded.fetch }),
      model: 'text-embedding-3-small',
      dimensions: 512,
    })
    const store = new InMemoryMemoryStore({ embedder })
    await store.add([{ text: 'The user likes green tea.', scope: { user: 'u1' } }])
    const hits = await store.search('Which tea?', { scope: { user: 'u1' }, limit: 3 })

    await value(() => hits.map(hit => hit.memory.text)).read.should.eql([
      'The user likes green tea.',
    ])
    await value(() => recorded.requests[0]?.body).read.should.eql({
      model: 'text-embedding-3-small',
      input: ['The user likes green tea.'],
      encoding_format: 'float',
      dimensions: 512,
    })
  })

  test('memory in the agent loop', async function () {
    const store = new InMemoryMemoryStore({ embedder: new HashEmbedder() })
    await store.add([{ text: 'The user likes green tea.', scope: { user: 'u1', agent: 'helper' } }])
    const provider = new FakeProvider([
      FakeProvider.toolCall('remember', { text: 'The user lives in Halifax.' }),
      FakeProvider.text('Noted.'),
    ])
    const config = { name: 'helper', provider, model: 'claude-sonnet-4-6' }

    const scope = { user: 'u1', agent: 'helper' }
    const tools = [recallTool({ store, scope }), rememberTool({ store, scope })]
    const agent = withMemory(new LoopAgent({ ...config, tools }), { store, scope, limit: 5 })

    const events: AgentEvent[] = []
    const history = [
      { role: 'user' as const, content: [{ type: 'text' as const, text: 'I like tea.' }] },
    ]
    for await (const event of agent.run({ turnId: 't1', history })) events.push(event)
    const prompt = provider.requests[0]?.messages.at(-1)?.content[0]
    await value(() => (prompt?.type === 'text' ? prompt.text : '')).read.should.include(
      'The user likes green tea.',
    )
    const saved = await store.search('Halifax', { scope: { user: 'u1' } })
    await value(() => saved.map(hit => hit.memory.text)).read.should.include(
      'The user lives in Halifax.',
    )
  })
})
