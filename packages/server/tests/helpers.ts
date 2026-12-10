// Helpers of the server tests: a server with test tokens, and JSON:API requests.
import { expect } from 'vitest'
import { MEDIA_TYPE } from '@foreman-ts/protocol'
import type { FakeProvider } from '@foreman-ts/test-support'
import { createForemanServer } from '../src/index.ts'
import type { ForemanServerOptions, Principal, RunTurn, ToolCallRequest } from '../src/index.ts'

export const USERS: Record<string, Principal> = {
  alice: { id: 'alice', apiKey: 'key-1' },
  bob: { id: 'bob' },
}

export function testServer(options: Partial<ForemanServerOptions> = {}) {
  return createForemanServer({ authenticate: token => USERS[token] ?? null, ...options })
}

export type TestServer = ReturnType<typeof testServer>

export interface Sent {
  status: number
  headers: Headers
  body: unknown
}

/** Sends one request to the server, as `alice` unless `token` says otherwise. */
export async function send(
  server: TestServer,
  method: string,
  path: string,
  options: { body?: unknown; token?: string | null; headers?: Record<string, string> } = {},
): Promise<Sent> {
  const headers: Record<string, string> = { accept: MEDIA_TYPE }
  const token = options.token === undefined ? 'alice' : options.token
  if (token !== null) headers['authorization'] = `Bearer ${token}`
  if (options.body !== undefined) headers['content-type'] = MEDIA_TYPE
  Object.assign(headers, options.headers)
  const init: RequestInit = { method, headers }
  if (options.body !== undefined)
    init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body)
  const response = await server.fetch(new Request(`http://foreman.test${path}`, init))
  const text = await response.text()
  return {
    status: response.status,
    headers: response.headers,
    body: text === '' ? null : (JSON.parse(text) as unknown),
  }
}

/** The `data.id` of a JSON:API answer. */
export function idOf(sent: Sent): string {
  const body = sent.body
  if (typeof body === 'object' && body !== null && 'data' in body) {
    const data = body.data
    if (typeof data === 'object' && data !== null && 'id' in data && typeof data.id === 'string')
      return data.id
  }
  throw new Error(`no data.id in ${JSON.stringify(body)}`)
}

/** Waits until `check` is true, or fails after `ms`. */
export async function until(check: () => boolean, ms = 1000): Promise<void> {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('until: the condition did not come true')
    await new Promise(resolve => setTimeout(resolve, 1))
  }
}

/**
 * A small run of a turn on FakeProvider, for the tests of the seam. It is not the turn runner
 * of @foreman-ts/core: it streams the text, runs each tool call, and asks the model again
 * until an answer has no tool call.
 */
export function fakeRunner(provider: FakeProvider, maxSteps = 5): RunTurn {
  return async run => {
    for (let step = 0; step < maxSteps; step++) {
      const calls: ToolCallRequest[] = []
      for await (const chunk of provider.stream(
        { model: run.agent.attributes.model ?? 'fake', messages: [] },
        { signal: run.signal },
      )) {
        if (chunk.type === 'text-delta') await run.text(chunk.text)
        else if (chunk.type === 'tool-call')
          calls.push({ name: chunk.name, arguments: chunk.arguments })
        else if (chunk.type === 'usage') await run.addUsage(chunk, 0.01)
        else if (chunk.type === 'error') throw new Error(chunk.message)
      }
      if (calls.length === 0) return
      for (const call of calls) await run.callTool(call)
    }
  }
}

/** Creates a session, an agent and the agent turn. Gives their ids. */
export async function agentTurn(
  server: TestServer,
  options: {
    tools?: {
      name: string
      execution?: string
      approval?: string
      webhookUrl?: string
      inputSchema?: Record<string, unknown>
    }[]
    /** An agent that exists. Without it, the helper makes one. */
    agent?: string
  } = {},
) {
  for (const tool of options.tools ?? [])
    expect(
      (
        await send(server, 'POST', '/foreman/tools', {
          body: { data: { type: 'tool', attributes: tool } },
        })
      ).status,
    ).toBe(201)
  const agent =
    options.agent ??
    idOf(
      await send(server, 'POST', '/foreman/agents', {
        body: { data: { type: 'agent', attributes: { name: 'Helper', kind: 'loop' } } },
      }),
    )
  const session = idOf(
    await send(server, 'POST', '/foreman/sessions', {
      body: { data: { type: 'session', attributes: { mode: 'strict' } } },
    }),
  )
  const sent = await send(server, 'POST', '/foreman/turns', {
    body: {
      data: {
        type: 'turn',
        attributes: { author: 'agent', authorId: agent },
        relationships: { session: { data: { type: 'session', id: session } } },
      },
    },
  })
  expect(sent.status).toBe(201)
  return { agent, session, turn: idOf(sent) }
}
