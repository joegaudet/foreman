import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ProviderMessage } from '@foreman-ts/protocol'
import type { AgentEvent, TurnResult } from '@foreman-ts/core'
import type { ContractContext, ContractSubject } from '@foreman-ts/core/contract'
import { agentContract } from '@foreman-ts/core/contract'
import type { RecordedRequest } from '@foreman-ts/test-support'
import { RecordedFetch, heldResponse } from '@foreman-ts/test-support'
import { A2AAgent } from '../src/index.ts'

const recording = (name: string) =>
  readFileSync(new URL(`../recordings/${name}`, import.meta.url), 'utf8')

const SSE = { 'content-type': 'text/event-stream' }
const JSON_TYPE = { 'content-type': 'application/json' }
const card = () => ({ body: recording('agent-card.json'), headers: JSON_TYPE })

/** The texts of the parts of the messages that the client sent. */
function sentTexts(requests: readonly RecordedRequest[]): string[] {
  return requests.flatMap(request => {
    const body = request.body
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return []
    const params = body.params
    if (typeof params !== 'object' || params === null || Array.isArray(params)) return []
    const message = params.message
    if (typeof message !== 'object' || message === null || Array.isArray(message)) return []
    const parts = Array.isArray(message.parts) ? message.parts : []
    return parts.flatMap(part =>
      typeof part === 'object' &&
      part !== null &&
      !Array.isArray(part) &&
      typeof part.text === 'string'
        ? [part.text]
        : [],
    )
  })
}

const STREAMS: Record<string, string> = {
  text: 'text.sse',
  history: 'history.sse',
  error: 'error.sse',
}

function subject(context: ContractContext): ContractSubject {
  if (context.scenario === 'cancel') {
    const requests: string[] = []
    const agent = new A2AAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: async (input, init) => {
        const url = String(input)
        requests.push(url)
        if (url.endsWith('agent-card.json'))
          return new Response(recording('agent-card.json'), { headers: JSON_TYPE })
        const body = typeof init?.body === 'string' ? init.body : ''
        if (body.includes('CancelTask'))
          return new Response(recording('cancelled-task.json'), { headers: JSON_TYPE })
        return heldResponse(recording('cancel.sse'), init?.signal, { headers: SSE })
      },
    })
    return { agent }
  }
  const recorded = new RecordedFetch([
    card(),
    { body: recording(STREAMS[context.scenario]), headers: SSE, chunkSize: 19 },
  ])
  const agent = new A2AAgent({ name: 'remote', url: 'https://agent.test', fetch: recorded.fetch })
  return { agent, received: () => sentTexts(recorded.requests) }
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

describe('A2AAgent', () => {
  describe('the agent contract suite', () => {
    for (const c of agentContract({
      create: subject,
      // A2A has no tool calls in its protocol, so the tool and approval scenarios do not apply.
      scenarios: ['text', 'history', 'error', 'cancel'],
    }))
      it(c.name, c.run)
  })

  it('reads the agent card, then sends the last user message as JSON-RPC', async () => {
    const recorded = new RecordedFetch([card(), { body: recording('text.sse'), headers: SSE }])
    const agent = new A2AAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: recorded.fetch,
      contextId: 'session-1',
    })
    await collect(agent.run({ turnId: 't1', history: [user('Old'), user('Hi')] }))
    expect(recorded.requests[0].url).toBe('https://agent.test/.well-known/agent-card.json')
    const request = recorded.requests[1]
    expect(request.url).toBe('https://agent.test/a2a')
    expect(request.headers.accept).toBe('text/event-stream')
    expect(request.body).toMatchObject({
      jsonrpc: '2.0',
      method: 'SendStreamingMessage',
      params: {
        message: {
          messageId: 't1-u',
          contextId: 'session-1',
          role: 'ROLE_USER',
          parts: [{ text: 'Hi' }],
        },
      },
    })
  })

  it('reads the card one time for many turns', async () => {
    const recorded = new RecordedFetch([
      card(),
      { body: recording('history.sse'), headers: SSE },
      { body: recording('history.sse').replace('"id":1', '"id":2'), headers: SSE },
    ])
    const agent = new A2AAgent({ name: 'remote', url: 'https://agent.test', fetch: recorded.fetch })
    await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    const { result } = await collect(agent.run({ turnId: 't2', history: [user('Hi')] }))
    expect(result.state).toBe('done')
    expect(recorded.requests).toHaveLength(3)
  })

  it('gives the artifacts as the answer, not the progress messages', async () => {
    const recorded = new RecordedFetch([card(), { body: recording('text.sse'), headers: SSE }])
    const agent = new A2AAgent({ name: 'remote', url: 'https://agent.test', fetch: recorded.fetch })
    const { events } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    const texts = events.flatMap(e => (e.type === 'text-delta' ? [e.text] : []))
    expect(texts).toEqual(['Hello ', 'from the agent.'])
  })

  it('gives the question of an input-required task as the answer', async () => {
    const recorded = new RecordedFetch([
      card(),
      { body: recording('input-required.sse'), headers: SSE },
    ])
    const agent = new A2AAgent({ name: 'remote', url: 'https://agent.test', fetch: recorded.fetch })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.state).toBe('done')
    expect(result.messages[0].message.content).toEqual([{ type: 'text', text: 'Which city?' }])
  })

  it('continues an input-required task in the next turn of the context', async () => {
    const recorded = new RecordedFetch([
      card(),
      { body: recording('input-required.sse'), headers: SSE },
      { body: recording('input-answered.sse'), headers: SSE },
      { body: recording('history.sse').replace('"id":1', '"id":3'), headers: SSE },
    ])
    const agent = new A2AAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: recorded.fetch,
      contextId: 'ctx-1',
    })
    await collect(agent.run({ turnId: 't1', history: [user('Weather?')] }))
    const { result } = await collect(agent.run({ turnId: 't2', history: [user('Paris')] }))
    expect(result.messages[0].message.content).toEqual([
      { type: 'text', text: 'It is sunny in Paris.' },
    ])
    await collect(agent.run({ turnId: 't3', history: [user('Thanks')] }))
    const taskIds = recorded.requests.slice(1).map(request => {
      const body = request.body as { params: { message: { taskId?: string } } }
      return body.params.message.taskId ?? ''
    })
    expect(taskIds).toEqual(['', 'task-1', ''])
  })

  it('fails the turn on a JSON-RPC error in the stream', async () => {
    const recorded = new RecordedFetch([card(), { body: recording('rpc-error.sse'), headers: SSE }])
    const agent = new A2AAgent({ name: 'remote', url: 'https://agent.test', fetch: recorded.fetch })
    const { result } = await collect(agent.run({ turnId: 't1', history: [user('Hi')] }))
    expect(result.state).toBe('error')
    expect(result.error).toContain('The remote agent failed.')
  })

  it('cancels the remote task when the signal aborts', async () => {
    const bodies: string[] = []
    const agent = new A2AAgent({
      name: 'remote',
      url: 'https://agent.test',
      fetch: async (input, init) => {
        if (String(input).endsWith('agent-card.json'))
          return new Response(recording('agent-card.json'), { headers: JSON_TYPE })
        const body = typeof init?.body === 'string' ? init.body : ''
        bodies.push(body)
        if (body.includes('CancelTask'))
          return new Response(recording('cancelled-task.json'), { headers: JSON_TYPE })
        return heldResponse(recording('cancel.sse'), init?.signal, { headers: SSE })
      },
    })
    const controller = new AbortController()
    for await (const event of agent.run(
      { turnId: 't1', history: [user('Hi')] },
      { signal: controller.signal },
    ))
      if (event.type === 'text-delta') controller.abort()
    await new Promise(resolve => setTimeout(resolve, 10))
    expect(
      bodies.some(body => body.includes('"method":"CancelTask"') && body.includes('task-1')),
    ).toBe(true)
  })
})
