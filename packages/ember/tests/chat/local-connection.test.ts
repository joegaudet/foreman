import { describe, expect, it } from 'vitest'
import { ScriptedAgent } from '@foreman-ts/core/contract'
import { LocalConnection } from '../../src/chat/local-connection.ts'
import type { ChatSink } from '../../src/chat/connection.ts'

/** A sink that keeps what the connection gives. */
function recorder() {
  const got = {
    events: [] as Record<string, unknown>[],
    resources: [] as Record<string, unknown>[],
  }
  const sink: ChatSink = {
    event: raw => got.events.push(raw as Record<string, unknown>),
    resource: raw => got.resources.push(raw as Record<string, unknown>),
    online: () => undefined,
  }
  return { got, sink }
}

const clock = () => new Date('2026-12-04T00:00:00.000Z')

describe('LocalConnection', () => {
  it('runs the agent in the page and gives the session events and resources', async () => {
    const agent = new ScriptedAgent('helper', [[{ text: 'Hi there.' }]])
    const connection = new LocalConnection({
      session: 's1',
      agent: 'helper',
      user: 'ana',
      agentFor: () => agent,
      clock,
    })
    const { got, sink } = recorder()
    connection.connect(sink)
    await connection.send({
      type: 'message',
      text: 'Hello',
      parent: null,
      agents: ['helper'],
      attachments: [],
    })
    await connection.settled()
    expect(connection.lastAnswer).toBe('Hi there.')
    expect(got.resources.map(resource => resource['type'])).toContain('turn')
    const types = got.events.map(event => event['type'])
    expect(types).toContain('token.delta')
    expect(types.at(-1)).toBe('notification')
    expect(agent.received).toEqual(['Hello'])
  })

  it('refuses a command that it cannot do', async () => {
    const connection = new LocalConnection({
      session: 's1',
      agent: 'helper',
      user: 'ana',
      agentFor: () => new ScriptedAgent('helper', []),
    })
    await expect(connection.send({ type: 'mode', mode: 'strict' })).rejects.toThrow(/cannot do/)
  })
})
