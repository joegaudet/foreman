// The samples of agents/a2a.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { A2AAgent } from '@foreman-ts/agent-a2a'
import { RecordedFetch } from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { turnOf, value } from 'docs-app/tests/helpers/values'

const card = {
  name: 'Travel',
  description: 'Plans trips.',
  supportedInterfaces: [
    { url: 'https://agents.example.com/a2a', protocolBinding: 'JSONRPC', protocolVersion: '1.0' },
  ],
  version: '1.0.0',
  capabilities: { streaming: true },
  defaultInputModes: ['text/plain'],
  defaultOutputModes: ['text/plain'],
  skills: [{ id: 'trips', name: 'Trips', description: 'Plans trips.', tags: ['travel'] }],
}

/** An SSE stream of JSON-RPC results. */
const sse = (id: number, ...results: object[]) =>
  results.map(result => `data: ${JSON.stringify({ jsonrpc: '2.0', id, result })}\n\n`).join('')
const SSE = { 'content-type': 'text/event-stream' }
const status = (state: string, text?: string) => ({
  statusUpdate: {
    taskId: 'task-1',
    contextId: 's1',
    status: {
      state,
      ...(text
        ? {
            message: {
              messageId: 'm1',
              contextId: 's1',
              taskId: 'task-1',
              role: 'ROLE_AGENT',
              parts: [{ text }],
            },
          }
        : {}),
    },
  },
})

const user = (turnId: string, text: string) => ({
  turnId,
  history: [{ role: 'user' as const, content: [{ type: 'text' as const, text }] }],
})

module('Guide | agents | a2a', function (hooks) {
  setupRenderingTest(hooks)

  test('an input-required task continues in the next turn of the context', async function () {
    const sessionId = 's1'
    const recorded = new RecordedFetch([
      { body: JSON.stringify(card), headers: { 'content-type': 'application/json' } },
      { headers: SSE, body: sse(1, status('TASK_STATE_INPUT_REQUIRED', 'Which city?')) },
      {
        headers: SSE,
        body: sse(
          2,
          {
            artifactUpdate: {
              taskId: 'task-1',
              contextId: 's1',
              artifact: { artifactId: 'a1', parts: [{ text: 'It is sunny in Paris.' }] },
              lastChunk: true,
            },
          },
          status('TASK_STATE_COMPLETED'),
        ),
      },
    ])

    const agent = new A2AAgent({
      name: 'travel',
      url: 'https://agents.example.com',
      contextId: sessionId,
      fetch: recorded.fetch,
    })

    await turnOf(agent.run(user('t1', 'Weather?'))).text.should.equal('Which city?')
    await turnOf(agent.run(user('t2', 'Paris'))).text.should.equal('It is sunny in Paris.')
    await value(() => JSON.stringify(recorded.requests[2]?.body)).read.should.include(
      '"taskId":"task-1"',
    )
  })
})
