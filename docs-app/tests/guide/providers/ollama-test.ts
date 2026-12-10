// The samples of providers/ollama.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { LoopAgent } from '@foreman-ts/core'
import { OllamaProvider } from '@foreman-ts/provider-ollama'
import { RecordedFetch } from '@foreman-ts/test-support'
import { turnOf, value } from 'docs-app/tests/helpers/values'

/** Newline-delimited JSON: one object on each line. */
const ndjson = (lines: object[]) => lines.map(line => JSON.stringify(line)).join('\n') + '\n'

const tags = {
  models: [
    {
      name: 'qwen3:8b',
      size: 5_200_000_000,
      digest: 'abc',
      modified_at: '2026-12-01T09:00:00Z',
      details: { family: 'qwen3', parameter_size: '8.2B', quantization_level: 'Q4_K_M' },
    },
  ],
}

module('Guide | providers/ollama', function () {
  test('the models of the server', async function () {
    const statuses: string[] = []
    const show = (status: string) => statuses.push(status)
    const recorded = new RecordedFetch([
      { body: ndjson([{ status: 'pulling manifest' }, { status: 'success' }]) },
      { body: JSON.stringify(tags) },
      { body: '{}' },
      { body: '{}' },
    ])

    const ollama = new OllamaProvider({
      keepAlive: '10m',
      options: { num_ctx: 8192 },
      fetch: recorded.fetch,
    })
    for await (const progress of ollama.pull('qwen3:8b')) show(progress.status)
    const models = await ollama.list()
    await ollama.keepAlive('qwen3:8b', '30m')
    await ollama.unload('qwen3:8b')

    await value(() => statuses).read.should.eql(['pulling manifest', 'success'])
    await value(() => models[0]?.parameterSize).read.should.equal('8.2B')
    await value(() => recorded.requests.map(request => request.url)).read.should.eql([
      'http://localhost:11434/api/pull',
      'http://localhost:11434/api/tags',
      'http://localhost:11434/api/generate',
      'http://localhost:11434/api/generate',
    ])
  })

  test('embeddings and a loop agent', async function () {
    const recorded = new RecordedFetch([
      { body: JSON.stringify({ embeddings: [[0.1, 0.2, -0.3]] }) },
      {
        body: ndjson([
          { message: { role: 'assistant', content: 'Hello.' }, done: false },
          { message: { role: 'assistant', content: '' }, done: true, done_reason: 'stop' },
        ]),
      },
    ])
    const ollama = new OllamaProvider({ keepAlive: '10m', fetch: recorded.fetch })

    const agent = new LoopAgent({ name: 'local', provider: ollama, model: 'qwen3:8b' })
    const vectors = await ollama.embed({ model: 'nomic-embed-text', input: ['green tea'] })

    await turnOf(agent.run({ turnId: 't1', history: [] })).text.should.equal('Hello.')
    await value(() => vectors).read.should.eql([[0.1, 0.2, -0.3]])
  })
})
