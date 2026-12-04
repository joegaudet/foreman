// The samples of providers/openai.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { LoopAgent } from '@foreman-ts/core'
import { OPENAI_COMPATIBLE_BASE_URLS, OpenAIProvider } from '@foreman-ts/provider-openai'
import { RecordedFetch } from '@foreman-ts/test-support'
import { turnOf, value } from 'docs-app/tests/helpers/values'

/** A chat completions stream: one `data:` line for each chunk, then `[DONE]`. */
const sse = (chunks: object[]) =>
  [...chunks.map(chunk => JSON.stringify(chunk)), '[DONE]']
    .map(data => `data: ${data}\n\n`)
    .join('')

const content = (text: string, finish: string | null = null) => ({
  choices: [{ index: 0, delta: { content: text }, finish_reason: finish }],
})
const usage = { choices: [], usage: { prompt_tokens: 1000, completion_tokens: 100 } }

module('Guide | providers/openai', function () {
  test('a hosted open model on Groq, with the prices of Groq', async function () {
    const apiKey = 'gsk-test'
    const stream = sse([content('Hello.', 'stop'), usage])

    const recorded = new RecordedFetch([{ body: stream }])

    const groq = new OpenAIProvider({
      name: 'groq',
      apiKey,
      baseURL: OPENAI_COMPATIBLE_BASE_URLS.groq,
      fetch: recorded.fetch,
    })
    const agent = new LoopAgent({ name: 'helper', provider: groq, model: 'openai/gpt-oss-120b' })

    const turn = turnOf(agent.run({ turnId: 't1', history: [] }))
    await turn.text.should.equal('Hello.')
    // 1000 input tokens at 0.33 USD and 100 output tokens at 0.71 USD for one million.
    await turn.costUsd.should.above(0.0004)
    await turn.costUsd.should.below(0.00041)
    await value(() => recorded.requests[0]?.url).read.should.equal(
      'https://api.groq.com/openai/v1/chat/completions',
    )
  })

  test('a local server gets no authorization header', async function () {
    const recorded = new RecordedFetch([{ body: sse([content('Hi.', 'stop')]) }])
    const vllm = new OpenAIProvider({
      name: 'vllm',
      baseURL: OPENAI_COMPATIBLE_BASE_URLS.vllm,
      fetch: recorded.fetch,
    })
    const agent = new LoopAgent({ name: 'local', provider: vllm, model: 'qwen3-8b' })
    await turnOf(agent.run({ turnId: 't1', history: [] })).text.should.equal('Hi.')
    await value(() => recorded.requests[0]?.headers['authorization']).read.should.undefined()
  })

  test('a tool call in the text of an open model is repaired', async function () {
    const recorded = new RecordedFetch([
      {
        body: sse([
          content('<tool_call>{"name": "search", "arguments": {"q": "tea"}}</tool_call>', 'stop'),
        ]),
      },
      { body: sse([content('Green tea.', 'stop')]) },
    ])
    const provider = new OpenAIProvider({ name: 'vllm', fetch: recorded.fetch })
    const tools = [
      {
        name: 'search',
        description: 'Finds a text.',
        inputSchema: { type: 'object', properties: { q: { type: 'string' } } },
        run: () => 'Green tea is good.',
      },
    ]
    const agent = new LoopAgent({ name: 'local', provider, model: 'qwen3-8b', tools })
    const turn = turnOf(agent.run({ turnId: 't1', history: [] }))
    await turn.toolCalls.should.eql(['search'])
    await turn.text.should.equal('Green tea.')
  })

  test('embeddings', async function () {
    const apiKey = 'sk-test'
    const body = JSON.stringify({ data: [{ index: 0, embedding: [0.1, 0.2, -0.3] }] })
    const recorded = new RecordedFetch([{ body }])

    const openai = new OpenAIProvider({ apiKey, fetch: recorded.fetch })
    const vectors = await openai.embed({ model: 'text-embedding-3-small', input: ['green tea'] })

    await value(() => vectors).read.should.eql([[0.1, 0.2, -0.3]])
    await value(() => recorded.requests[0]?.url).read.should.equal(
      'https://api.openai.com/v1/embeddings',
    )
  })
})
