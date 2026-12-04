import { describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import type { SessionEvent } from '@foreman-ts/protocol'
import { FakeProvider } from '@foreman-ts/test-support'
import { Vault, verifyWebhookSignature } from '../src/index.ts'
import type { RunTurn, ToolOutcome, WebhookFetch } from '../src/index.ts'
import { agentTurn, fakeRunner, idOf, send, testServer } from './helpers.ts'
import type { TestServer } from './helpers.ts'

/** The events of a server, as short text: `machine turn stream`, `token.delta Hello`. */
function record(server: TestServer) {
  const events: SessionEvent[] = []
  server.bridge.onEvent(event => events.push(event))
  const lines = () =>
    events.map(event => {
      switch (event.type) {
        case 'machine':
          return `${event.machine} ${event.event}${event.args.length ? ` ${JSON.stringify(event.args)}` : ''}`
        case 'token.delta':
          return `delta ${event.text}`
        case 'notification':
          return `notification ${event.kind}`
        default:
          return event.type
      }
    })
  return { events, lines }
}

async function attributes(server: TestServer, path: string) {
  const sent = await send(server, 'GET', path)
  return (sent.body as { data: { attributes: Record<string, unknown> } }).data.attributes
}

describe('an agent turn', () => {
  it('streams the answer, and the machines go from start to end', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('Hello there', { usage: { inputTokens: 10, outputTokens: 2 } }),
    ])
    const server = testServer({ runTurn: fakeRunner(provider) })
    const { lines, events } = record(server)
    const { session, turn } = await agentTurn(server)
    await server.runtime.settled(turn)

    expect(lines()).toEqual([
      expect.stringMatching(/^session submit/),
      'turn stream',
      'delta Hello',
      'delta  there',
      'turn finish',
      'session agentDone',
      'notification run-done',
    ])
    expect(events.map(event => event.seq)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(events.every(event => event.session === session)).toBe(true)
    expect(await attributes(server, `/foreman/turns/${turn}`)).toMatchObject({
      state: 'done',
      usage: { inputTokens: 10, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0 },
      costUsd: 0.01,
    })
    expect(await attributes(server, `/foreman/sessions/${session}`)).toMatchObject({
      state: 'idle',
    })
    const messages = await send(server, 'GET', `/foreman/messages?filter[turn]=${turn}`)
    expect(messages.body).toMatchObject({
      data: [{ attributes: { role: 'assistant', parts: [{ type: 'text', text: 'Hello there' }] } }],
    })
  })

  it('gives the run the history, the agent and the tools', async () => {
    let seen: Parameters<RunTurn>[0] | undefined
    const server = testServer({
      runTurn: async run => {
        seen = run
      },
    })
    const sessionId = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const userTurn = idOf(
      await send(server, 'POST', '/foreman/turns', {
        body: {
          data: {
            type: 'turn',
            attributes: { author: 'user', authorId: 'alice' },
            relationships: { session: { data: { type: 'session', id: sessionId } } },
          },
        },
      }),
    )
    const sentMessage = await send(server, 'POST', '/foreman/messages', {
      body: {
        data: {
          type: 'message',
          attributes: { role: 'user', parts: [{ type: 'text', text: 'Hi' }] },
          relationships: { turn: { data: { type: 'turn', id: userTurn } } },
        },
      },
    })
    expect(sentMessage.status).toBe(201)
    await send(server, 'POST', '/foreman/tools', {
      body: { data: { type: 'tool', attributes: { name: 'search' } } },
    })
    const agent = idOf(
      await send(server, 'POST', '/foreman/agents', {
        body: { data: { type: 'agent', attributes: { name: 'Helper', kind: 'loop' } } },
      }),
    )
    const turn = idOf(
      await send(server, 'POST', '/foreman/turns', {
        body: {
          data: {
            type: 'turn',
            attributes: { author: 'agent', authorId: agent },
            relationships: { session: { data: { type: 'session', id: sessionId } } },
          },
        },
      }),
    )
    await server.runtime.settled(turn)
    expect(seen?.agent.id).toBe(agent)
    expect(seen?.history.map(message => message.attributes.parts)).toEqual([
      [{ type: 'text', text: 'Hi' }],
    ])
    expect(seen?.tools.map(tool => tool.attributes.name)).toEqual(['search'])
  })

  it('fails the turn when the run throws, and tells the clients', async () => {
    const server = testServer({
      runTurn: fakeRunner(new FakeProvider([FakeProvider.error('boom')])),
    })
    const { lines } = record(server)
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect(lines().slice(-3)).toEqual([
      'turn fail ["boom"]',
      'session agentDone',
      'notification error',
    ])
    expect(await attributes(server, `/foreman/turns/${turn}`)).toMatchObject({ state: 'error' })
  })

  it('fails the turn when the server has no turn runner', async () => {
    const server = testServer()
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect(await attributes(server, `/foreman/turns/${turn}`)).toMatchObject({ state: 'error' })
  })

  it('refuses a second agent turn while the session is busy', async () => {
    let release = () => {}
    const server = testServer({
      runTurn: () =>
        new Promise<void>(resolve => {
          release = resolve
        }),
    })
    const { session, agent, turn } = await agentTurn(server)
    const second = await send(server, 'POST', '/foreman/turns', {
      body: {
        data: {
          type: 'turn',
          attributes: { author: 'agent', authorId: agent },
          relationships: { session: { data: { type: 'session', id: session } } },
        },
      },
    })
    expect(second.status).toBe(409)
    release()
    await server.runtime.settled(turn)
  })

  it('stops a turn: the turn is cancelled and the session is idle', async () => {
    const server = testServer({
      runTurn: run =>
        new Promise<void>((_resolve, reject) => {
          run.signal.addEventListener('abort', () => reject(new Error('aborted')))
        }),
    })
    const { lines } = record(server)
    const { session, turn } = await agentTurn(server)
    await server.runtime.stop(session)
    expect(lines().slice(-2)).toEqual(['turn cancel', 'session stop'])
    expect(await attributes(server, `/foreman/turns/${turn}`)).toMatchObject({
      state: 'cancelled',
    })
    expect(await attributes(server, `/foreman/sessions/${session}`)).toMatchObject({
      state: 'idle',
    })
  })

  it('refuses an agent that does not exist', async () => {
    const server = testServer()
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const sent = await send(server, 'POST', '/foreman/turns', {
      body: {
        data: {
          type: 'turn',
          attributes: { author: 'agent', authorId: 'nobody' },
          relationships: { session: { data: { type: 'session', id: session } } },
        },
      },
    })
    expect(sent.status).toBe(422)
  })

  it('changes the mode of an idle session through the session machine', async () => {
    const server = testServer()
    const { lines } = record(server)
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const sent = await send(server, 'PATCH', `/foreman/sessions/${session}`, {
      body: { data: { type: 'session', id: session, attributes: { mode: 'round-robin' } } },
    })
    expect(sent.status).toBe(200)
    expect(lines()).toEqual(['session setMode ["round-robin"]'])
    expect((await server.runtime.machineOf(session)).mode).toBe('round-robin')
  })
})

describe('the tool router', () => {
  it('runs a server tool with the auto policy', async () => {
    const outcomes: ToolOutcome[] = []
    const provider = new FakeProvider([
      FakeProvider.toolCall('add', { a: 40, b: 2 }),
      FakeProvider.text('It is 42.'),
    ])
    const runner = fakeRunner(provider)
    const server = testServer({
      tools: { add: args => Number(args['a']) + Number(args['b']) },
      runTurn: async run => {
        const original = run.callTool
        await runner({
          ...run,
          callTool: async call => {
            const outcome = await original(call)
            outcomes.push(outcome)
            return outcome
          },
        })
      },
    })
    const { lines } = record(server)
    const { turn } = await agentTurn(server, { tools: [{ name: 'add', approval: 'auto' }] })
    await server.runtime.settled(turn)
    expect(outcomes).toEqual([{ toolCall: expect.any(String), ok: true, result: 42 }])
    expect(lines()).toContain('tool-call run')
    expect(lines()).toContain('tool-call succeed')
    const calls = await send(server, 'GET', `/foreman/tool-calls?filter[turn]=${turn}`)
    expect(calls.body).toMatchObject({
      data: [{ attributes: { name: 'add', state: 'succeeded', result: 42, error: null } }],
    })
  })

  it('denies a tool with the deny policy, and an unknown tool', async () => {
    const outcomes: ToolOutcome[] = []
    const server = testServer({
      runTurn: async run => {
        outcomes.push(await run.callTool({ name: 'rm', arguments: {} }))
        outcomes.push(await run.callTool({ name: 'nothing', arguments: {} }))
      },
    })
    const { turn } = await agentTurn(server, { tools: [{ name: 'rm', approval: 'deny' }] })
    await server.runtime.settled(turn)
    expect(outcomes.map(outcome => (outcome.ok ? 'ok' : outcome.denied))).toEqual([true, true])
    expect(await attributes(server, `/foreman/turns/${turn}`)).toMatchObject({ state: 'done' })
  })

  it('checks the arguments against the schema before the approval (ADR 0110, ADR 0193)', async () => {
    const outcomes: ToolOutcome[] = []
    let runs = 0
    const server = testServer({
      tools: {
        search: () => {
          runs += 1
          return 'found'
        },
      },
      runTurn: async run => {
        outcomes.push(await run.callTool({ name: 'search', arguments: { q: 7 } }))
      },
    })
    const { lines } = record(server)
    const inputSchema = {
      type: 'object',
      properties: { q: { type: 'string' } },
      required: ['q'],
    }
    const { turn } = await agentTurn(server, {
      tools: [{ name: 'search', approval: 'ask', inputSchema }],
    })
    await server.runtime.settled(turn)
    const error =
      'The arguments of the tool search are not valid: /q must be string. Correct the arguments and call the tool again.'
    expect(outcomes).toEqual([{ toolCall: expect.any(String), ok: false, error }])
    expect(runs).toBe(0)
    expect(lines()).not.toContain('notification approval-needed')
    expect(lines()).toEqual(
      expect.arrayContaining(['tool-call run', `tool-call fail ${JSON.stringify([error])}`]),
    )
    expect(await send(server, 'GET', '/foreman/tool-calls')).toMatchObject({
      body: { data: [{ attributes: { state: 'failed', error } }] },
    })
  })

  it('asks for approval, and runs the tool when the user approves', async () => {
    const outcomes: ToolOutcome[] = []
    const server = testServer({
      tools: { search: () => 'found' },
      runTurn: async run => {
        outcomes.push(await run.callTool({ name: 'search', arguments: { q: 'x' } }))
      },
    })
    const { lines } = record(server)
    const { turn } = await agentTurn(server, { tools: [{ name: 'search', approval: 'ask' }] })
    let approvals = await send(server, 'GET', '/foreman/approvals')
    for (let i = 0; i < 100 && (approvals.body as { data: unknown[] }).data.length === 0; i++) {
      await new Promise(resolve => setTimeout(resolve, 1))
      approvals = await send(server, 'GET', '/foreman/approvals')
    }
    const approval = (approvals.body as { data: { id: string }[] }).data[0]?.id ?? ''
    expect(await attributes(server, `/foreman/turns/${turn}`)).toMatchObject({
      state: 'awaitingHuman',
      humanKind: 'approval',
    })
    expect(lines()).toContain('notification approval-needed')
    const answered = await send(server, 'PATCH', `/foreman/approvals/${approval}`, {
      body: { data: { type: 'approval', id: approval, attributes: { answer: 'approve' } } },
    })
    expect(answered.status).toBe(200)
    expect(answered.body).toMatchObject({ data: { attributes: { state: 'answered' } } })
    await server.runtime.settled(turn)
    expect(outcomes).toEqual([{ toolCall: expect.any(String), ok: true, result: 'found' }])
    expect(lines()).toEqual(
      expect.arrayContaining([
        'turn requestHuman ["approval"]',
        'tool.resume',
        'turn answerHuman',
        'tool-call approve',
      ]),
    )
    const again = await send(server, 'PATCH', `/foreman/approvals/${approval}`, {
      body: { data: { type: 'approval', id: approval, attributes: { answer: 'deny' } } },
    })
    expect(again.status).toBe(422)
  })

  it('denies the tool when the user denies it', async () => {
    const outcomes: ToolOutcome[] = []
    const server = testServer({
      tools: { search: () => 'found' },
      runTurn: async run => {
        outcomes.push(await run.callTool({ name: 'search', arguments: {} }))
      },
    })
    const { turn } = await agentTurn(server, { tools: [{ name: 'search', approval: 'ask' }] })
    let id = ''
    for (let i = 0; i < 100 && id === ''; i++) {
      await new Promise(resolve => setTimeout(resolve, 1))
      const list = await send(server, 'GET', '/foreman/approvals')
      id = (list.body as { data: { id: string }[] }).data[0]?.id ?? ''
    }
    await send(server, 'PATCH', `/foreman/approvals/${id}`, {
      body: { data: { type: 'approval', attributes: { answer: 'deny' } } },
    })
    await server.runtime.settled(turn)
    expect(outcomes).toEqual([
      {
        toolCall: expect.any(String),
        ok: false,
        error: 'The user denied the tool call.',
        denied: true,
      },
    ])
  })

  it('fails the tool call when the server tool throws', async () => {
    const outcomes: ToolOutcome[] = []
    const server = testServer({
      tools: {
        broken: () => {
          throw new Error('disk full')
        },
      },
      runTurn: async run => {
        outcomes.push(await run.callTool({ name: 'broken', arguments: {} }))
      },
    })
    const { turn } = await agentTurn(server, { tools: [{ name: 'broken', approval: 'auto' }] })
    await server.runtime.settled(turn)
    expect(outcomes).toEqual([{ toolCall: expect.any(String), ok: false, error: 'disk full' }])
  })

  it('calls a webhook tool with a signed POST and the secret of the vault', async () => {
    const vault = new Vault({ key: randomBytes(32) })
    await vault.put('webhook-secret', 'hook-s3cret')
    const sent: { url: string; body: string; signature: string }[] = []
    const fetch: WebhookFetch = async (url, init) => {
      sent.push({ url, body: init.body, signature: init.headers['foreman-signature'] ?? '' })
      return Response.json({ result: { temperature: 4 } })
    }
    const outcomes: ToolOutcome[] = []
    const server = testServer({
      vault,
      webhooks: {
        allow: ['tools.example.com'],
        fetch,
        lookup: async () => ['93.184.216.34'],
        secretRef: 'vault:webhook-secret',
      },
      runTurn: async run => {
        outcomes.push(await run.callTool({ name: 'weather', arguments: { city: 'Halifax' } }))
      },
    })
    const { turn, session } = await agentTurn(server, {
      tools: [
        {
          name: 'weather',
          approval: 'auto',
          execution: 'webhook',
          webhookUrl: 'https://tools.example.com/weather',
        },
      ],
    })
    await server.runtime.settled(turn)
    expect(outcomes).toEqual([
      { toolCall: expect.any(String), ok: true, result: { temperature: 4 } },
    ])
    expect(sent[0]?.url).toBe('https://tools.example.com/weather')
    expect(JSON.parse(sent[0]?.body ?? '{}')).toMatchObject({
      session,
      turn,
      name: 'weather',
      arguments: { city: 'Halifax' },
    })
    expect(
      verifyWebhookSignature('hook-s3cret', sent[0]?.signature ?? '', sent[0]?.body ?? ''),
    ).toBe(true)
  })

  it('fails a webhook tool whose host is not on the allow list', async () => {
    const vault = new Vault({ key: randomBytes(32) })
    await vault.put('webhook-secret', 's')
    const outcomes: ToolOutcome[] = []
    const server = testServer({
      vault,
      webhooks: { allow: ['tools.example.com'], secretRef: 'vault:webhook-secret' },
      runTurn: async run => {
        outcomes.push(await run.callTool({ name: 'meta', arguments: {} }))
      },
    })
    const { turn } = await agentTurn(server, {
      tools: [
        {
          name: 'meta',
          approval: 'auto',
          execution: 'webhook',
          webhookUrl: 'https://169.254.169.254/latest',
        },
      ],
    })
    await server.runtime.settled(turn)
    expect(outcomes[0]).toMatchObject({ ok: false, error: expect.stringMatching(/allow list/) })
  })
})
