// The lifetime of an agent that keeps one session (ADR 0195): one agent for each Foreman
// session, and `close()` when the session ends or the server stops. The ACP fixture answers
// `Prompt <n>: ...`, so a second turn on the same process says `Prompt 2`.
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import { AcpAgent } from '@foreman-ts/agent-acp'
import type { AgentFactory } from '../src/index.ts'
import { idOf, send, testServer, until } from './helpers.ts'
import type { TestServer } from './helpers.ts'

const fixture = new URL('../../agent-acp/tests/fixtures/acp-agent.ts', import.meta.url).pathname

function acpAgents(keepSession: boolean) {
  const made: string[] = []
  const stderr: string[] = []
  const factory: AgentFactory = agent => {
    made.push(agent.id)
    return new AcpAgent({
      name: agent.attributes.name,
      command: process.execPath,
      args: [fixture, 'session'],
      cwd: tmpdir(),
      stderr: text => stderr.push(text),
      keepSession,
    })
  }
  return { factory, made, stderr }
}

async function agentTurnIn(server: TestServer, session: string, agent: string) {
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
  const sent = await send(server, 'GET', `/foreman/messages?filter[turn]=${turn}`)
  const [message] = (sent.body as { data: { attributes: { parts: { text?: string }[] } }[] }).data
  return message?.attributes.parts.map(part => part.text ?? '').join('') ?? ''
}

async function setUp(server: TestServer) {
  const agent = idOf(
    await send(server, 'POST', '/foreman/agents', {
      body: { data: { type: 'agent', attributes: { name: 'Coder', kind: 'acp' } } },
    }),
  )
  const session = async () =>
    idOf(
      await send(server, 'POST', '/foreman/sessions', {
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      }),
    )
  return { agent, session }
}

const closes = (stderr: string[]) => stderr.join('').split('stdin closed').length - 1

describe('an agent that keeps its session', () => {
  it('serves each Foreman session with one agent, and closes it with the session', async () => {
    const { factory, made, stderr } = acpAgents(true)
    const server = testServer({ agents: factory })
    const { agent, session } = await setUp(server)
    const first = await session()
    expect(await agentTurnIn(server, first, agent)).toMatch(/^Prompt 1:/)
    expect(await agentTurnIn(server, first, agent)).toMatch(/^Prompt 2:/)
    expect(made).toEqual([agent])

    const second = await session()
    expect(await agentTurnIn(server, second, agent)).toMatch(/^Prompt 1:/)
    expect(made).toEqual([agent, agent])

    expect((await send(server, 'DELETE', `/foreman/sessions/${first}`)).status).toBe(204)
    await until(() => closes(stderr) === 1, 5000)

    server.close()
    await until(() => closes(stderr) === 2, 5000)
  }, 20_000)

  it('makes a new agent for each turn when the agent does not keep its session', async () => {
    const { factory, made } = acpAgents(false)
    const server = testServer({ agents: factory })
    const { agent, session } = await setUp(server)
    const first = await session()
    expect(await agentTurnIn(server, first, agent)).toMatch(/^Prompt 1:/)
    expect(await agentTurnIn(server, first, agent)).toMatch(/^Prompt 1:/)
    expect(made).toEqual([agent, agent])
    server.close()
  }, 20_000)
})
