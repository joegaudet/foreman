// The samples of providers/webllm.md, run as tests (ADR 0181). A fake engine plays the chunks:
// the tests need no GPU.
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { LoopAgent } from '@foreman-ts/core'
import { WebLLMProvider } from '@foreman-ts/provider-webllm'
import type { WebLLMEngine } from '@foreman-ts/provider-webllm'
import { turnOf, value } from 'docs-app/tests/helpers/values'

type Create = WebLLMEngine['chat']['completions']['create']
type Chunk = Awaited<ReturnType<Create>> extends AsyncIterable<infer C> ? C : never

const chunk = (text: string, finish: 'stop' | null = null): Chunk => ({
  id: 'chatcmpl-1',
  object: 'chat.completion.chunk',
  created: 1764800000,
  model: 'Llama-3.1-8B-Instruct-q4f16_1-MLC',
  choices: [{ index: 0, delta: { content: text }, finish_reason: finish }],
})

/** A fake engine that gives one answer for each request. */
function fakeEngine(answers: string[]): WebLLMEngine {
  return {
    chat: {
      completions: {
        create: async () => {
          const text = answers.shift() ?? ''
          return (async function* () {
            await Promise.resolve()
            yield chunk(text, 'stop')
          })()
        },
      },
    },
    interruptGenerate: () => undefined,
  }
}

module('Guide | providers/webllm', function () {
  test('a loop agent on a WebLLM engine repairs a tool call in the text', async function () {
    const loaded: string[] = []
    const loadEngine = async (model: string) => {
      loaded.push(model)
      return fakeEngine([
        '<tool_call>{"name": "search", "arguments": {"q": "tea"}}</tool_call>',
        'Green tea.',
      ])
    }
    const tools = [
      {
        name: 'search',
        description: 'Finds a text.',
        inputSchema: { type: 'object', properties: { q: { type: 'string' } } },
        run: () => 'Green tea is good.',
      },
    ]

    const model = 'Llama-3.1-8B-Instruct-q4f16_1-MLC'
    const provider = new WebLLMProvider({ engine: () => loadEngine(model) })
    const agent = new LoopAgent({ name: 'local', provider, model, tools })

    const turn = turnOf(agent.run({ turnId: 't1', history: [] }))
    await turn.toolCalls.should.eql(['search'])
    await turn.text.should.equal('Green tea.')
    await value(() => loaded).read.should.eql([model])
  })
})
