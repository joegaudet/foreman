// The samples of agents/ag-ui.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { AgUiAgent } from '@foreman-ts/agent-ag-ui'
import type { ApprovalAnswer, FormAnswer, Tool } from '@foreman-ts/core'
import { RecordedFetch } from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { turnOf, value } from 'docs-app/tests/helpers/values'

/** An SSE stream of AG-UI events. */
const sse = (...events: object[]) =>
  events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('')
const SSE = { 'content-type': 'text/event-stream' }

const answer = (runId: string, text: string) =>
  sse(
    { type: 'RUN_STARTED', threadId: 's1', runId },
    { type: 'TEXT_MESSAGE_START', messageId: `${runId}-m`, role: 'assistant' },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: `${runId}-m`, delta: text },
    { type: 'TEXT_MESSAGE_END', messageId: `${runId}-m` },
    { type: 'RUN_FINISHED', threadId: 's1', runId },
  )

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

module('Guide | agents | ag-ui', function (hooks) {
  setupRenderingTest(hooks)

  test('the remote agent calls a Foreman tool, and a new run gets the result', async function () {
    const token = 'secret'
    const sessionId = 's1'
    const recorded = new RecordedFetch([
      {
        headers: SSE,
        body: sse(
          { type: 'RUN_STARTED', threadId: 's1', runId: 'r1' },
          { type: 'TOOL_CALL_START', toolCallId: 'c1', toolCallName: 'weather' },
          { type: 'TOOL_CALL_ARGS', toolCallId: 'c1', delta: '{"city":"Paris"}' },
          { type: 'TOOL_CALL_END', toolCallId: 'c1' },
          { type: 'RUN_FINISHED', threadId: 's1', runId: 'r1' },
        ),
      },
      { headers: SSE, body: answer('r2', 'It is sunny in Paris.') },
    ])

    const agent = new AgUiAgent({
      name: 'research',
      url: 'https://agents.example.com/research',
      headers: { authorization: `Bearer ${token}` },
      threadId: sessionId,
      tools: [weatherTool],
      fetch: recorded.fetch,
    })

    const turn = turnOf(agent.run(input))
    await turn.toolCalls.should.eql(['weather'])
    await turn.text.should.equal('It is sunny in Paris.')
    await value(() => recorded.requests.length).read.should.equal(2)
    await value(() => recorded.requests[0]?.headers['authorization']).read.should.equal(
      'Bearer secret',
    )
  })

  test('an interrupt becomes a form step of the turn', async function () {
    const recorded = new RecordedFetch([
      {
        headers: SSE,
        body: sse(
          { type: 'RUN_STARTED', threadId: 's1', runId: 'r1' },
          {
            type: 'RUN_FINISHED',
            threadId: 's1',
            runId: 'r1',
            outcome: {
              type: 'interrupt',
              interrupts: [
                {
                  id: 'int-1',
                  reason: 'input_required',
                  message: 'Which city?',
                  responseSchema: { type: 'object', properties: { city: { type: 'string' } } },
                },
              ],
            },
          },
        ),
      },
      { headers: SSE, body: answer('r2', 'It is sunny in Paris.') },
    ])
    const agent = new AgUiAgent({
      name: 'research',
      url: 'https://agents.example.com/research',
      fetch: recorded.fetch,
    })
    const questions: string[] = []
    const forms: [string, string[]][] = []
    const ask = async (question: string): Promise<ApprovalAnswer> => {
      questions.push(question)
      return { approved: true }
    }
    const showForm = async (prompt: string, fields: string[]): Promise<FormAnswer> => {
      forms.push([prompt, fields])
      return { submitted: true, values: { city: 'Paris' } }
    }

    const turn = agent.run(input, {
      approve: async request => ask(`Run ${request.name}?`),
      form: async request => showForm(request.prompt, request.fields),
    })

    await turnOf(turn).text.should.equal('It is sunny in Paris.')
    await value(() => forms).read.should.eql([['Which city?', ['city']]])
    await value(() => questions).read.should.eql([])
    await value(() => JSON.stringify(recorded.requests[1]?.body)).read.should.include(
      '"resume":[{"interruptId":"int-1","status":"resolved","payload":{"city":"Paris"}}]',
    )
  })
})
