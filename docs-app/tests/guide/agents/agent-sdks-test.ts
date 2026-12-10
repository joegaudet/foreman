// The samples of agents/agent-sdks.md that run in a browser, run as tests (ADR 0181). The
// Claude Agent SDK sample is in agent-sdks.node.mts.
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { ToolLoopAgent } from 'ai'
import { MockLanguageModelV4, convertArrayToReadableStream } from 'ai/test'
import { AiSdkAgent } from '@foreman-ts/agent-sdk/ai'
import { LangGraphAgent } from '@foreman-ts/agent-sdk/langgraph'
import type { Tool } from '@foreman-ts/core'
import { RecordedFetch } from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { turnOf, value } from 'docs-app/tests/helpers/values'

const weatherTool: Tool = {
  name: 'weather',
  description: 'Gives the weather of a city.',
  inputSchema: { type: 'object', properties: { city: { type: 'string' } } },
  approval: 'auto',
  run: () => ({ sky: 'sunny' }),
}

const input = {
  turnId: 't1',
  history: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'Weather?' }] }],
}

type MockOptions = ConstructorParameters<typeof MockLanguageModelV4>[0]
type StreamResult = Exclude<
  NonNullable<MockOptions>['doStream'],
  ((...args: never[]) => unknown) | unknown[] | undefined
>
type StreamPart = StreamResult['stream'] extends ReadableStream<infer P> ? P : never

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 3, text: 3, reasoning: 0 },
}
const stream = (parts: StreamPart[]): StreamResult => ({
  stream: convertArrayToReadableStream(parts),
})

/** A model that calls the weather tool, then answers. */
const model = new MockLanguageModelV4({
  doStream: [
    stream([
      { type: 'stream-start', warnings: [] },
      { type: 'tool-call', toolCallId: 'c1', toolName: 'weather', input: '{"city":"Paris"}' },
      { type: 'finish', finishReason: { unified: 'tool-calls', raw: 'tool_calls' }, usage },
    ]),
    stream([
      { type: 'stream-start', warnings: [] },
      { type: 'text-start', id: 't1' },
      { type: 'text-delta', id: 't1', delta: 'It is sunny in Paris.' },
      { type: 'text-end', id: 't1' },
      { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage },
    ]),
  ],
})

/** A LangGraph stream of one AI message chunk. */
const chunk = (id: string, content: string, calls: object[] = []) =>
  `event: messages\ndata: ${JSON.stringify([
    { type: 'AIMessageChunk', id, content, tool_calls: [], tool_call_chunks: calls },
    { langgraph_node: 'agent' },
  ])}\n\n`
const SSE = { 'content-type': 'text/event-stream' }

module('Guide | agents | agent sdks', function (hooks) {
  setupRenderingTest(hooks)

  test('an AI SDK agent calls a Foreman tool', async function () {
    const agent = new AiSdkAgent({
      name: 'helper',
      agent: tools => new ToolLoopAgent({ model, tools }),
      tools: [weatherTool],
    })

    const turn = turnOf(agent.run(input))
    await turn.toolCalls.should.eql(['weather'])
    await turn.text.should.equal('It is sunny in Paris.')
  })

  test('a LangGraph graph ends its run at a Foreman tool, and a new run gets the result', async function () {
    const recorded = new RecordedFetch([
      {
        headers: SSE,
        body: chunk('m1', '', [
          {
            name: 'weather',
            args: '{"city":"Paris"}',
            id: 'c1',
            index: 0,
            type: 'tool_call_chunk',
          },
        ]),
      },
      { headers: SSE, body: chunk('m2', 'It is sunny in Paris.') },
    ])

    const graph = new LangGraphAgent({
      name: 'graph',
      apiUrl: 'http://localhost:2024',
      assistantId: 'agent',
      tools: [weatherTool],
      apiKey: null,
      fetch: recorded.fetch,
    })

    const turn = turnOf(graph.run(input))
    await turn.toolCalls.should.eql(['weather'])
    await turn.text.should.equal('It is sunny in Paris.')
    await value(() => JSON.stringify(recorded.requests[0]?.body)).read.should.include(
      '"on_disconnect":"cancel"',
    )
  })
})
