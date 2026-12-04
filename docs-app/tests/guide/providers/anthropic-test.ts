// The samples of providers/anthropic.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { LoopAgent } from '@foreman-ts/core'
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'
import { RecordedFetch } from '@foreman-ts/test-support'
import { runTurn, turnOf, value } from 'docs-app/tests/helpers/values'

/** A server-sent event stream of the Messages API, one `data:` line for each event. */
const sse = (events: object[]) => events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('')

const delta = (index: number, value: object) => ({
  type: 'content_block_delta',
  index,
  delta: value,
})

function answer(blocks: object[]): string {
  return sse([
    {
      type: 'message_start',
      message: { usage: { input_tokens: 1000, cache_read_input_tokens: 0, output_tokens: 1 } },
    },
    ...blocks,
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 100 } },
    { type: 'message_stop' },
  ])
}

module('Guide | providers/anthropic', function () {
  test('a loop agent runs on a recorded stream', async function () {
    const apiKey = 'sk-ant-test'
    const stream = answer([delta(0, { type: 'text_delta', text: 'Hello.' })])

    const recorded = new RecordedFetch([{ body: stream }])
    const provider = new AnthropicProvider({ apiKey, cacheTtl: '1h', fetch: recorded.fetch })
    const agent = new LoopAgent({ name: 'helper', provider, model: 'claude-sonnet-4-6' })

    const turn = turnOf(agent.run({ turnId: 't1', history: [] }))
    await turn.text.should.equal('Hello.')
    await turn.costUsd.should.above(0)
    await value(() => recorded.requests[0]?.url).read.should.equal(
      'https://api.anthropic.com/v1/messages',
    )
  })

  test('a signed thinking block goes first in the assistant message', async function () {
    const stream = answer([
      delta(0, { type: 'thinking_delta', thinking: 'The user says hello.' }),
      delta(0, { type: 'signature_delta', signature: 'EqQBCgIYAhIM' }),
      delta(1, { type: 'text_delta', text: 'Hello.' }),
    ])
    const recorded = new RecordedFetch([{ body: stream }])
    const provider = new AnthropicProvider({ apiKey: 'sk-ant-test', fetch: recorded.fetch })
    const agent = new LoopAgent({ name: 'helper', provider, model: 'claude-sonnet-4-6' })

    const run = await runTurn(agent.run({ turnId: 't1', history: [] }))
    await value(() => run.result.messages[0]?.message.content).read.should.eql([
      { type: 'thinking', text: 'The user says hello.', signature: 'EqQBCgIYAhIM' },
      { type: 'text', text: 'Hello.' },
    ])
  })

  test('an HTTP error becomes an error chunk', async function () {
    const recorded = new RecordedFetch([
      { status: 400, body: '{"error":{"type":"invalid_request_error","message":"Bad."}}' },
    ])
    const provider = new AnthropicProvider({ apiKey: 'sk-ant-test', fetch: recorded.fetch })
    const chunks: unknown[] = []
    const request = {
      model: 'claude-sonnet-4-6',
      messages: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'Hi' }] }],
    }
    for await (const chunk of provider.stream(request)) chunks.push(chunk)
    await value(() => chunks).read.should.eql([
      { type: 'error', message: 'HTTP 400: Bad.' },
      { type: 'finish', reason: 'error' },
    ])
  })
})
