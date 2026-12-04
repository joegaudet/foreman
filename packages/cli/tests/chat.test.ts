import { PassThrough } from 'node:stream'
import { describe, expect, it } from 'vitest'
import type { RunTurn } from '@foreman-ts/server'
import { run, testServer, until } from './helpers.ts'
import type { TestServer } from './helpers.ts'

/** Starts `foreman chat` with a stdin that the test writes to, and its output so far. */
function chat(server: TestServer, args: string[]) {
  const stdin = new PassThrough()
  let out = ''
  let errors = ''
  const done = run(server, ['chat', ...args], {
    stdin,
    stdout: text => {
      out += text
    },
    stderr: text => {
      errors += text
    },
  })
  return {
    stdin,
    done,
    out: () => out,
    errors: () => errors,
    type: (line: string) => stdin.write(`${line}\n`),
  }
}

async function agent(server: TestServer, name = 'Helper') {
  const record = await server.resources.create('agent', {
    data: { type: 'agent', attributes: { name, kind: 'loop' } },
  })
  return record.id
}

/** A turn runner that answers with the text of the last user message. */
const echo: RunTurn = async turn => {
  const last = turn.history.at(-1)
  const part = last?.attributes.parts[0]
  await turn.text('You said: ')
  await turn.text(part?.type === 'text' ? part.text : '?')
}

describe('foreman chat', () => {
  it('sends a message and streams the agent turn', async () => {
    const server = testServer({ runTurn: echo })
    await agent(server)
    const session = chat(server, ['--agent', 'Helper', '--user', 'joe'])
    await until(() => session.out().includes('> '))
    session.type('Hello')
    await until(() => session.out().includes('You said: Hello'))
    await until(() => session.out().split('> ').length >= 3)
    session.type('/exit')
    const result = await session.done
    expect(session.errors()).toBe('')
    expect(result.code).toBe(0)
    const [record] = await server.resources.list('session')
    expect(record).toBeDefined()
    const messages = await server.resources.list('message')
    expect(messages.map(message => message.attributes.role)).toEqual(['user', 'assistant'])
    server.close()
  })

  it('asks the user to approve a tool call, and sends the answer', async () => {
    const server = testServer({
      tools: { delete_file: () => 'deleted' },
      runTurn: async turn => {
        const outcome = await turn.callTool({ name: 'delete_file', arguments: { path: 'a.txt' } })
        await turn.text(outcome.ok ? 'The tool ran.' : 'The tool did not run.')
      },
    })
    await server.resources.create('tool', {
      data: { type: 'tool', attributes: { name: 'delete_file', approval: 'ask' } },
    })
    await agent(server)
    const session = chat(server, ['--agent', 'Helper', '--user', 'joe'])
    await until(() => session.out().includes('> '))
    session.type('Delete a.txt')
    await until(() => session.out().includes('Run the tool delete_file?'))
    expect(session.out()).toContain('{"path":"a.txt"}')
    session.type('y')
    await until(() => session.out().includes('The tool ran.'))
    session.stdin.end()
    expect((await session.done).code).toBe(0)
    const [approval] = await server.resources.list('approval')
    expect(approval?.attributes).toMatchObject({ state: 'answered', answer: 'approve' })
    server.close()
  })

  it('denies a tool call when the answer is no', async () => {
    const server = testServer({
      tools: { delete_file: () => 'deleted' },
      runTurn: async turn => {
        const outcome = await turn.callTool({ name: 'delete_file', arguments: {} })
        await turn.text(outcome.ok ? 'The tool ran.' : 'The tool did not run.')
      },
    })
    await server.resources.create('tool', {
      data: { type: 'tool', attributes: { name: 'delete_file', approval: 'ask' } },
    })
    await agent(server)
    const session = chat(server, ['--agent', 'Helper', '--user', 'joe'])
    await until(() => session.out().includes('> '))
    session.type('Delete it')
    await until(() => session.out().includes('Run the tool delete_file?'))
    session.type('n')
    await until(() => session.out().includes('The tool did not run.'))
    session.stdin.end()
    await session.done
    server.close()
  })

  it('shows a turn that fails', async () => {
    const server = testServer({
      runTurn: async () => {
        throw new Error('The model is not there.')
      },
    })
    await agent(server)
    const session = chat(server, ['--agent', 'Helper', '--user', 'joe', '--message', 'Hi'])
    const result = await session.done
    expect(result.code).toBe(1)
    expect(session.out() + session.errors()).toContain('The model is not there.')
    server.close()
  })

  it('sends one message with --message and stops after the turn', async () => {
    const server = testServer({ runTurn: echo })
    await agent(server)
    const session = chat(server, ['--agent', 'Helper', '--user', 'joe', '--message', 'Once'])
    const result = await session.done
    expect(result.code).toBe(0)
    expect(session.out()).toContain('You said: Once')
    server.close()
  })

  it('continues a session with --session', async () => {
    const server = testServer({ runTurn: echo })
    await agent(server)
    const first = chat(server, ['--agent', 'Helper', '--user', 'joe', '--message', 'One'])
    await first.done
    const [record] = await server.resources.list('session')
    const second = chat(server, [
      '--agent',
      'Helper',
      '--user',
      'joe',
      '--session',
      record?.id ?? '',
      '--message',
      'Two',
    ])
    expect((await second.done).code).toBe(0)
    expect(await server.resources.list('session')).toHaveLength(1)
    expect(await server.resources.list('message')).toHaveLength(4)
    server.close()
  })

  it('takes the user from whoami when there is no --user, and needs an agent that exists', async () => {
    const server = testServer({ runTurn: echo })
    await agent(server)
    const noUser = await run(server, ['chat', '--agent', 'Helper', '--message', 'Hi'])
    expect(noUser.stderr).toBe('')
    expect(noUser.code).toBe(0)
    const noAgent = await run(server, ['chat', '--agent', 'Nobody'])
    expect(noAgent.stderr).toContain('No agent has the id or name Nobody.')
    const withEnv = await run(server, ['chat', '--agent', 'Helper', '--message', 'Hi'], {
      env: { FOREMAN_URL: 'http://foreman.test', FOREMAN_TOKEN: 'secret', FOREMAN_USER: 'joe' },
    })
    expect(withEnv.code).toBe(0)
    server.close()
  })

  it('uses the only agent when there is one and no --agent', async () => {
    const server = testServer({ runTurn: echo })
    await agent(server)
    const result = await run(server, ['chat', '--user', 'joe', '--message', 'Hi'])
    expect(result.stdout).toContain('You said: Hi')
    server.close()
  })
})
