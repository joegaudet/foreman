import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HttpAgent } from '@ag-ui/client'
import type { ProviderMessage } from '@foreman-ts/protocol'
import type { AgentEvent, FormRequest, TurnResult } from '@foreman-ts/core'
import type { ContractContext, ContractSubject } from '@foreman-ts/core/contract'
import { CONTRACT, agentContract, contractTool } from '@foreman-ts/core/contract'
import { RecordedFetch, heldResponse } from '@foreman-ts/test-support'
import { AgUiAgent, toAgUiMessages } from '../src/index.ts'

const recording = (name: string) =>
  readFileSync(new URL(`../recordings/${name}`, import.meta.url), 'utf8')

const SSE = { 'content-type': 'text/event-stream' }

/** The recorded answers of the remote AG-UI agent for each scenario. */
const SCENARIOS: Record<string, string[]> = {
  text: ['text.sse'],
  history: ['history.sse'],
  tool: ['backend-tool.sse'],
  approval: ['frontend-call.sse', 'after-denial.sse'],
  error: ['error.sse'],
}

/** The texts of the user messages of each request. */
function userTexts(recorded: RecordedFetch): string[] {
  return recorded.requests.flatMap(request => {
    const body = request.body
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return []
    const messages = body.messages
    if (!Array.isArray(messages)) return []
    return messages.flatMap(message =>
      typeof message === 'object' &&
      message !== null &&
      !Array.isArray(message) &&
      message.role === 'user' &&
      typeof message.content === 'string'
        ? [message.content]
        : [],
    )
  })
}

function subject(context: ContractContext): ContractSubject {
  if (context.scenario === 'cancel') {
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: async (_url, init) =>
        heldResponse(recording('cancel.sse'), init.signal, { headers: SSE }),
    })
    return { agent }
  }
  const recorded = new RecordedFetch(
    SCENARIOS[context.scenario].map(name => ({
      body: recording(name),
      headers: SSE,
      chunkSize: 17,
    })),
  )
  const agent = new AgUiAgent({
    name: 'remote',
    url: 'https://agent.test/run',
    fetch: recorded.fetch,
    tools: context.scenario === 'approval' ? context.tools : [],
  })
  return { agent, received: () => userTexts(recorded) }
}

async function collect(events: AsyncIterable<AgentEvent>) {
  const all: AgentEvent[] = []
  for await (const event of events) all.push(event)
  const last = all.at(-1)
  if (last?.type !== 'done') throw new Error('no done')
  return { events: all, result: last.result as TurnResult }
}

const user = (text: string): ProviderMessage => ({
  role: 'user',
  content: [{ type: 'text', text }],
})

describe('AgUiAgent', () => {
  describe('the agent contract suite', () => {
    for (const c of agentContract({
      create: subject,
      scenarios: ['text', 'history', 'tool', 'error', 'cancel', 'approval'],
    }))
      it(c.name, c.run)
  })

  it('sends the run input: thread, run id, messages and tools', async () => {
    const recorded = new RecordedFetch([{ body: recording('text.sse'), headers: SSE }])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      headers: { authorization: 'Bearer t' },
      fetch: recorded.fetch,
      threadId: 'session-1',
      tools: [contractTool()],
    })
    await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    const request = recorded.requests[0]
    expect(request.url).toBe('https://agent.test/run')
    expect(request.method).toBe('POST')
    expect(request.headers.authorization).toBe('Bearer t')
    expect(request.headers.accept).toBe('text/event-stream')
    expect(request.body).toMatchObject({
      threadId: 'session-1',
      runId: 't1-r1',
      messages: [{ id: 't1-h1', role: 'user', content: 'Hi' }],
      tools: [
        {
          name: 'lookup',
          description: 'Finds a fact about a subject.',
          parameters: contractTool().inputSchema,
        },
      ],
    })
  })

  it('gives the usage of RUN_FINISHED', async () => {
    const recorded = new RecordedFetch([{ body: recording('text.sse'), headers: SSE }])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: recorded.fetch,
    })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.usage).toMatchObject({ inputTokens: 12, outputTokens: 5 })
  })

  it('reads TEXT_MESSAGE_CHUNK and TOOL_CALL_CHUNK events', async () => {
    const recorded = new RecordedFetch([{ body: recording('chunks.sse'), headers: SSE }])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: recorded.fetch,
    })
    const { events, result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(events.find(e => e.type === 'tool-call')).toEqual({
      type: 'tool-call',
      toolCall: 'tc-1',
      name: 'search',
      arguments: { q: 'x' },
    })
    expect(result.state).toBe('done')
    expect(result.messages[0].message.content[0]).toEqual({
      type: 'text',
      text: 'Hello from the agent.',
    })
  })

  it('runs a Foreman tool here, then sends its result in a second run', async () => {
    const recorded = new RecordedFetch([
      { body: recording('frontend-call.sse'), headers: SSE },
      { body: recording('after-tool.sse'), headers: SSE },
    ])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: recorded.fetch,
      tools: [contractTool()],
    })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.state).toBe('done')
    expect(recorded.requests).toHaveLength(2)
    expect(recorded.requests[1].body).toMatchObject({
      runId: 't1-r2',
      messages: [
        { role: 'user', content: 'Hi' },
        {
          role: 'assistant',
          content: 'Let me look.',
          toolCalls: [
            {
              id: 'tc-1',
              type: 'function',
              function: { name: 'lookup', arguments: '{"query":"foreman"}' },
            },
          ],
        },
        { role: 'tool', toolCallId: 'tc-1', content: CONTRACT.toolResult },
      ],
    })
  })

  const runsOf = (names: string[]) =>
    new RecordedFetch(names.map(name => ({ body: recording(name), headers: SSE })))

  it('asks for the approval of an interrupt of a tool call, and resumes the run', async () => {
    const recorded = runsOf(['interrupt.sse', 'after-interrupt.sse'])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: recorded.fetch,
    })
    const asked: string[] = []
    const { events, result } = await collect(
      agent.run(
        { turnId: 't1', history: [user('Delete it.')] },
        {
          approve: async request => {
            asked.push(`${request.toolCall} ${request.name}`)
            return { approved: true }
          },
        },
      ),
    )
    expect(asked).toEqual(['tc-1 delete_file'])
    expect(recorded.requests[1].body).toMatchObject({
      runId: 't1-r2',
      resume: [{ interruptId: 'int-1', status: 'resolved', payload: { approved: true } }],
    })
    const callEvents = events.flatMap(e =>
      e.type === 'machine' && e.machine === 'tool-call' ? [e.event] : [],
    )
    expect(callEvents).toEqual(['requestApproval', 'approve', 'succeed'])
    expect(result.state).toBe('done')
    expect(result.messages.at(-1)?.message.content).toEqual([{ type: 'text', text: 'Done.' }])
  })

  it('sends a denial of an interrupt as the answer of the resume', async () => {
    const recorded = runsOf(['interrupt.sse', 'after-denial.sse'])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: recorded.fetch,
    })
    const { events } = await collect(
      agent.run(
        { turnId: 't1', history: [user('Delete it.')] },
        { approve: async () => ({ approved: false, reason: 'not-now' }) },
      ),
    )
    expect(recorded.requests[1].body).toMatchObject({
      resume: [
        {
          interruptId: 'int-1',
          status: 'resolved',
          payload: { approved: false, reason: 'not-now' },
        },
      ],
    })
    expect(events).toContainEqual(
      expect.objectContaining({ machine: 'tool-call', event: 'deny', args: ['not-now'] }),
    )
  })

  it('gives another interrupt to the interrupt function of the config', async () => {
    const recorded = runsOf(['form-interrupt.sse', 'after-form.sse'])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: recorded.fetch,
      interrupt: async interrupt => ({ status: 'resolved', payload: { city: interrupt.message } }),
    })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Weather?')] }))
    expect(recorded.requests[1].body).toMatchObject({
      resume: [{ interruptId: 'int-2', status: 'resolved', payload: { city: 'Which city?' } }],
    })
    expect(result.state).toBe('done')
  })

  it('makes another interrupt a form step of the turn, and resumes with the values', async () => {
    const recorded = runsOf(['form-interrupt.sse', 'after-form.sse'])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: recorded.fetch,
    })
    const forms: FormRequest[] = []
    const { events, result } = await collect(
      agent.run(
        { turnId: 't1', history: [user('Weather?')] },
        {
          form: async request => {
            forms.push(request)
            return { submitted: true, values: { city: 'Paris' } }
          },
        },
      ),
    )
    expect(forms).toMatchObject([{ id: 'int-2', prompt: 'Which city?', fields: ['city'] }])
    expect(events).toContainEqual(
      expect.objectContaining({ machine: 'turn', event: 'requestHuman', args: ['form'] }),
    )
    expect(recorded.requests[1].body).toMatchObject({
      resume: [{ interruptId: 'int-2', status: 'resolved', payload: { city: 'Paris' } }],
    })
    expect(result.state).toBe('done')
  })

  it('cancels the interrupt when the person does not submit the form', async () => {
    const recorded = runsOf(['form-interrupt.sse', 'after-form.sse'])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: recorded.fetch,
    })
    await collect(
      agent.run(
        { turnId: 't1', history: [user('Weather?')] },
        { form: async () => ({ submitted: false }) },
      ),
    )
    expect(recorded.requests[1].body).toMatchObject({
      resume: [{ interruptId: 'int-2', status: 'cancelled' }],
    })
  })

  it('ends the turn at an interrupt that nobody can answer', async () => {
    const recorded = runsOf(['form-interrupt.sse'])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: recorded.fetch,
    })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Weather?')] }))
    expect(result.state).toBe('done')
    expect(recorded.requests).toHaveLength(1)
  })

  it('cancels the turn when it stops during the approval of an interrupt', async () => {
    const recorded = runsOf(['interrupt.sse', 'after-interrupt.sse'])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test/run',
      fetch: recorded.fetch,
    })
    const controller = new AbortController()
    const { result } = await collect(
      agent.run(
        { turnId: 't1', history: [user('Delete it.')] },
        { signal: controller.signal, approve: () => new Promise(() => controller.abort()) },
      ),
    )
    expect(result.state).toBe('cancelled')
    expect(recorded.requests).toHaveLength(1)
  })

  it('fails the turn on an HTTP error', async () => {
    const recorded = new RecordedFetch([
      { body: '{"error":"down"}', status: 503, headers: { 'content-type': 'application/json' } },
    ])
    const agent = new AgUiAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: recorded.fetch,
    })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.state).toBe('error')
    expect(result.error).toContain('503')
  })

  it('calls abortRun of the AG-UI agent when the turn stops', async () => {
    class Remote extends HttpAgent {
      aborted = 0
      override abortRun() {
        this.aborted += 1
        super.abortRun()
      }
    }
    const remote = new Remote({
      url: 'https://agent.test',
      fetch: async (_url, init) =>
        heldResponse(recording('cancel.sse'), init.signal, { headers: SSE }),
    })
    const agent = new AgUiAgent({ name: 'remote', agent: remote })
    const controller = new AbortController()
    for await (const event of agent.run(
      { turnId: 't1', history: [user('Hi')] },
      { signal: controller.signal },
    ))
      if (event.type === 'text-delta') controller.abort()
    expect(remote.aborted).toBe(1)
  })

  it('takes an AG-UI agent object', async () => {
    const recorded = new RecordedFetch([{ body: recording('text.sse'), headers: SSE }])
    const remote = new HttpAgent({ url: 'https://agent.test', fetch: recorded.fetch })
    const agent = new AgUiAgent({ name: 'remote', agent: remote })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.state).toBe('done')
  })
})

describe('toAgUiMessages', () => {
  it('maps text, tool calls and tool results', () => {
    expect(
      toAgUiMessages(
        [
          user('Hi'),
          {
            role: 'assistant',
            content: [
              { type: 'text', text: 'Look.' },
              { type: 'tool-call', id: 'c1', name: 'lookup', arguments: { q: 1 } },
            ],
          },
          {
            role: 'user',
            content: [
              { type: 'tool-result', id: 'c1', result: 'ok' },
              { type: 'tool-result', id: 'c2', result: 'bad', isError: true },
            ],
          },
        ],
        't1',
      ),
    ).toEqual([
      { id: 't1-h1', role: 'user', content: 'Hi' },
      {
        id: 't1-h2',
        role: 'assistant',
        content: 'Look.',
        toolCalls: [
          { id: 'c1', type: 'function', function: { name: 'lookup', arguments: '{"q":1}' } },
        ],
      },
      { id: 't1-h3-c1', role: 'tool', toolCallId: 'c1', content: 'ok' },
      { id: 't1-h3-c2', role: 'tool', toolCallId: 'c2', content: 'bad', error: 'bad' },
    ])
  })
})
