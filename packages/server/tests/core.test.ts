import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { LoopAgent } from '@foreman-ts/core'
import type { Provider } from '@foreman-ts/core'
import type { JsonObject, SessionEvent } from '@foreman-ts/protocol'
import { MemoryRecordStore } from '@foreman-ts/registry'
import { FakeProvider } from '@foreman-ts/test-support'
import { Vault, loopAgents } from '../src/index.ts'
import type { AgentFactory } from '../src/index.ts'
import { agentTurn, idOf, send, testServer, until } from './helpers.ts'
import type { TestServer } from './helpers.ts'

/** An agent factory: a LoopAgent of `@foreman-ts/core` on a FakeProvider. */
function fakeAgents(provider: Provider): AgentFactory {
  return (agent, { tools }) =>
    new LoopAgent({ name: agent.attributes.name, provider, model: 'fake', tools })
}

function lines(server: TestServer) {
  const events: SessionEvent[] = []
  server.bridge.onEvent(event => events.push(event))
  return () =>
    events.map(event =>
      event.type === 'machine'
        ? `${event.machine} ${event.event}${event.args.length ? ` ${JSON.stringify(event.args)}` : ''}`
        : event.type === 'token.delta'
          ? `delta ${event.text}`
          : event.type === 'notification'
            ? `notification ${event.kind}`
            : event.type,
    )
}

async function data(server: TestServer, path: string) {
  return (await send(server, 'GET', path)).body as {
    data: { id: string; attributes: Record<string, unknown> }[]
  }
}

describe('agent turns on the turn runner of @foreman-ts/core', () => {
  it('streams the answer of a LoopAgent, and keeps its messages and usage', async () => {
    const provider = new FakeProvider([
      FakeProvider.text('Hello there', { usage: { inputTokens: 7, outputTokens: 2 } }),
    ])
    const server = testServer({ agents: fakeAgents(provider) })
    const events = lines(server)
    const { session, turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect(events()).toEqual([
      expect.stringMatching(/^session submit/),
      'turn stream',
      'delta Hello',
      'delta  there',
      'turn finish',
      'session agentDone',
      'notification run-done',
    ])
    const turnRecord = (await send(server, 'GET', `/foreman/turns/${turn}`)).body
    expect(turnRecord).toMatchObject({
      data: { attributes: { state: 'done', usage: { inputTokens: 7, outputTokens: 2 } } },
    })
    expect((await data(server, `/foreman/messages?filter[turn]=${turn}`)).data).toEqual([
      expect.objectContaining({
        id: `${turn}-m1`,
        attributes: expect.objectContaining({
          role: 'assistant',
          parts: [{ type: 'text', text: 'Hello there' }],
        }),
      }),
    ])
    expect((await send(server, 'GET', `/foreman/sessions/${session}`)).body).toMatchObject({
      data: { attributes: { state: 'idle' } },
    })
  })

  it('gives the history of the session to the agent', async () => {
    const provider = new FakeProvider([FakeProvider.text('Hi')])
    const server = testServer({ agents: fakeAgents(provider) })
    const session = idOf(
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
            relationships: { session: { data: { type: 'session', id: session } } },
          },
        },
      }),
    )
    await send(server, 'POST', '/foreman/messages', {
      body: {
        data: {
          type: 'message',
          attributes: { role: 'user', parts: [{ type: 'text', text: 'Find Halifax' }] },
          relationships: { turn: { data: { type: 'turn', id: userTurn } } },
        },
      },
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
            relationships: { session: { data: { type: 'session', id: session } } },
          },
        },
      }),
    )
    await server.runtime.settled(turn)
    expect(provider.requests[0]?.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'Find Halifax' }], cache: true },
    ])
  })

  it('runs a server tool: the tool call is a resource, and its machine events go out', async () => {
    const provider = new FakeProvider([
      FakeProvider.toolCall('add', { a: 40, b: 2 }),
      FakeProvider.text('It is 42.'),
    ])
    const server = testServer({
      agents: fakeAgents(provider),
      tools: { add: args => Number(args['a']) + Number(args['b']) },
    })
    const events = lines(server)
    const { turn } = await agentTurn(server, { tools: [{ name: 'add', approval: 'auto' }] })
    await server.runtime.settled(turn)
    const callId = `${turn}-call-add`
    expect(events()).toEqual(
      expect.arrayContaining([
        `turn requestTool ["${callId}"]`,
        'tool-call run',
        'tool-call succeed',
        `turn receiveToolResult ["${callId}"]`,
        'turn finish',
      ]),
    )
    expect((await data(server, `/foreman/tool-calls?filter[turn]=${turn}`)).data).toEqual([
      expect.objectContaining({
        id: callId,
        attributes: expect.objectContaining({ name: 'add', state: 'succeeded', result: 42 }),
      }),
    ])
    const messages = (await data(server, `/foreman/messages?filter[turn]=${turn}`)).data
    expect(messages.map(message => message.attributes['role'])).toEqual([
      'assistant',
      'tool',
      'assistant',
    ])
    expect(messages[0]?.attributes['parts']).toEqual([{ type: 'tool-call', toolCall: callId }])
    expect(messages[1]?.attributes['parts']).toEqual([
      { type: 'tool-result', toolCall: callId, result: '42', error: null },
    ])
  })

  it('gives the thinking, the tool calls and the results of earlier turns to the model, after a restart too', async () => {
    const store = new MemoryRecordStore()
    const first = new FakeProvider([
      [
        { type: 'thinking-delta', text: 'Add them.' },
        { type: 'thinking-signature', signature: 'sig-1' },
        { type: 'tool-call', id: 'call-add', name: 'add', arguments: { a: 40, b: 2 } },
        { type: 'finish', reason: 'tool-use' },
      ],
      FakeProvider.text('It is 42.'),
    ])
    const tools = { add: (args: JsonObject) => Number(args['a']) + Number(args['b']) }
    const before = testServer({ store, agents: fakeAgents(first), tools })
    const { agent, session, turn } = await agentTurn(before, {
      tools: [{ name: 'add', approval: 'auto' }],
    })
    await before.runtime.settled(turn)
    const thinking = (await data(before, `/foreman/messages?filter[turn]=${turn}`)).data[0]
    expect(thinking?.attributes['parts']).toEqual([
      { type: 'thinking', text: 'Add them.', signature: 'sig-1' },
      { type: 'tool-call', toolCall: `${turn}-call-add` },
    ])
    before.close()

    const second = new FakeProvider([FakeProvider.text('Yes.')])
    const after = testServer({ store, agents: fakeAgents(second), tools })
    const next = idOf(
      await send(after, 'POST', '/foreman/turns', {
        body: {
          data: {
            type: 'turn',
            attributes: { author: 'agent', authorId: agent },
            relationships: { session: { data: { type: 'session', id: session } } },
          },
        },
      }),
    )
    await after.runtime.settled(next)
    const callId = `${turn}-call-add`
    expect(second.requests[0]?.messages).toEqual([
      {
        role: 'assistant',
        content: [
          { type: 'thinking', text: 'Add them.', signature: 'sig-1' },
          { type: 'tool-call', id: callId, name: 'add', arguments: { a: 40, b: 2 } },
        ],
      },
      { role: 'user', content: [{ type: 'tool-result', id: callId, result: '42' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'It is 42.' }], cache: true },
    ])
  })

  it('asks a person for an ask tool, through the approval resource', async () => {
    const provider = new FakeProvider([
      FakeProvider.toolCall('search', { q: 'x' }),
      FakeProvider.text('Done.'),
    ])
    const server = testServer({ agents: fakeAgents(provider), tools: { search: () => 'found' } })
    const events = lines(server)
    const { turn } = await agentTurn(server, { tools: [{ name: 'search', approval: 'ask' }] })
    await until(() => events().includes('notification approval-needed'))
    const approval = (await data(server, '/foreman/approvals')).data[0]?.id ?? ''
    expect((await send(server, 'GET', `/foreman/turns/${turn}`)).body).toMatchObject({
      data: { attributes: { state: 'awaitingHuman', humanKind: 'approval' } },
    })
    await send(server, 'PATCH', `/foreman/approvals/${approval}`, {
      body: { data: { type: 'approval', attributes: { answer: 'approve' } } },
    })
    await server.runtime.settled(turn)
    expect(events()).toEqual(
      expect.arrayContaining(['tool-call requestApproval', 'tool-call approve', 'turn finish']),
    )
  })

  it('stops a run of the core: the turn is cancelled and the session is idle', async () => {
    const hang: Provider = {
      name: 'hang',
      async *stream(_request, options) {
        yield { type: 'text-delta', text: 'Thinking' }
        await new Promise((_resolve, reject) =>
          options?.signal?.addEventListener('abort', () => {
            const error = new Error('aborted')
            error.name = 'AbortError'
            reject(error)
          }),
        )
      },
    }
    const server = testServer({ agents: fakeAgents(hang) })
    const events = lines(server)
    const { session, turn } = await agentTurn(server)
    await until(() => events().includes('delta Thinking'))
    await server.runtime.stop(session)
    expect(events().slice(-2)).toEqual(['turn cancel', 'session stop'])
    expect((await send(server, 'GET', `/foreman/turns/${turn}`)).body).toMatchObject({
      data: { attributes: { state: 'cancelled' } },
    })
  })

  it('fails the turn when the model fails', async () => {
    const server = testServer({
      agents: fakeAgents(new FakeProvider([FakeProvider.error('boom')])),
    })
    const events = lines(server)
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect(events().slice(-3)).toEqual([
      'turn fail ["boom"]',
      'session agentDone',
      'notification error',
    ])
  })
})

describe('loopAgents', () => {
  it('makes a LoopAgent with the provider of the agent and the secret of the vault', async () => {
    const vault = new Vault({ key: randomBytes(32) })
    await vault.put('anthropic', 'sk-ant-test')
    const made: { kind: string; secret: string | null; model: string }[] = []
    const server = testServer({
      vault,
      agents: loopAgents({
        vault,
        createProvider: ({ provider, secret }) => {
          made.push({ kind: provider.attributes.kind, secret, model: '' })
          return new FakeProvider([FakeProvider.text('Hi')])
        },
      }),
    })
    const provider = idOf(
      await send(server, 'POST', '/foreman/providers', {
        body: {
          data: {
            type: 'provider',
            attributes: { name: 'Claude', kind: 'anthropic', credentialRef: 'vault:anthropic' },
          },
        },
      }),
    )
    const agent = idOf(
      await send(server, 'POST', '/foreman/agents', {
        body: {
          data: {
            type: 'agent',
            attributes: {
              name: 'Helper',
              kind: 'loop',
              model: 'claude-x',
              instructions: 'Be brief.',
            },
            relationships: { provider: { data: { type: 'provider', id: provider } } },
          },
        },
      }),
    )
    const session = idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
    const turn = idOf(
      await send(server, 'POST', '/foreman/turns', {
        body: {
          data: {
            type: 'turn',
            attributes: { author: 'agent', authorId: agent },
            relationships: { session: { data: { type: 'session', id: session } } },
          },
        },
      }),
    )
    await server.runtime.settled(turn)
    expect(made).toEqual([{ kind: 'anthropic', secret: 'sk-ant-test', model: '' }])
    expect((await send(server, 'GET', `/foreman/turns/${turn}`)).body).toMatchObject({
      data: { attributes: { state: 'done' } },
    })
  })

  it('fails the turn of an agent with no provider', async () => {
    const server = testServer({
      agents: loopAgents({ createProvider: () => new FakeProvider([]) }),
    })
    const { turn } = await agentTurn(server)
    await server.runtime.settled(turn)
    expect((await send(server, 'GET', `/foreman/turns/${turn}`)).body).toMatchObject({
      data: { attributes: { state: 'error' } },
    })
  })
})
