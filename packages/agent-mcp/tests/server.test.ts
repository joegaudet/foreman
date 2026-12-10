import { describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import type { ProviderMessage } from '@foreman-ts/protocol'
import { McpClient, agentMcpServer } from '../src/index.ts'
import type { ServableAgent, ServedEvent, ServedInput } from '../src/index.ts'

const textOf = (message: ProviderMessage) =>
  message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

/** A small Foreman agent for the tests: it plays text pieces, then ends as the scenario says. */
class TestAgent implements ServableAgent {
  readonly name = 'helper'
  readonly inputs: ServedInput[] = []
  aborted = false
  #pieces: string[]
  #end: 'done' | 'error' | 'hold'

  constructor(pieces: string[], end: 'done' | 'error' | 'hold' = 'done') {
    this.#pieces = pieces
    this.#end = end
  }

  async *run(
    input: ServedInput,
    options: { signal?: AbortSignal } = {},
  ): AsyncGenerator<ServedEvent> {
    this.inputs.push(input)
    for (const text of this.#pieces) {
      await Promise.resolve()
      yield { type: 'text-delta', message: `${input.turnId}-m1`, text }
    }
    if (this.#end === 'hold') {
      await new Promise<void>(resolve => {
        const stop = () => {
          this.aborted = true
          resolve()
        }
        if (options.signal?.aborted) stop()
        else options.signal?.addEventListener('abort', stop)
      })
      yield { type: 'done', result: { state: 'cancelled', error: null, messages: [] } }
      return
    }
    const text = this.#pieces.join('')
    yield this.#end === 'error'
      ? { type: 'done', result: { state: 'error', error: 'The agent failed.', messages: [] } }
      : {
          type: 'done',
          result: {
            state: 'done',
            error: null,
            messages: [
              {
                id: `${input.turnId}-m1`,
                message: { role: 'assistant', content: [{ type: 'text', text }] },
              },
            ],
          },
        }
  }
}

async function connect(agent: ServableAgent, options: Parameters<typeof agentMcpServer>[1] = {}) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await agentMcpServer(agent, options).connect(serverSide)
  const client = new Client({ name: 'test-client', version: '1.0.0' })
  await client.connect(clientSide)
  return client
}

describe('agentMcpServer', () => {
  it('lists one tool for the agent', async () => {
    const client = await connect(new TestAgent([]), { description: 'Answers questions.' })
    const { tools } = await client.listTools()
    expect(tools).toEqual([
      {
        name: 'helper',
        description: 'Answers questions.',
        inputSchema: {
          type: 'object',
          properties: {
            prompt: { type: 'string', description: 'The message to the agent.' },
            history: {
              type: 'array',
              description: 'The earlier messages of the conversation, oldest first.',
              items: {
                type: 'object',
                properties: {
                  role: { type: 'string', enum: ['user', 'assistant'] },
                  text: { type: 'string' },
                },
                required: ['role', 'text'],
              },
            },
          },
          required: ['prompt'],
        },
      },
    ])
    expect(client.getServerVersion()?.name).toBe('helper')
  })

  it('runs a turn and gives the answer as text and structured content', async () => {
    const agent = new TestAgent(['Hello ', 'from the agent.'])
    const client = await connect(agent)
    const result = await client.callTool({ name: 'helper', arguments: { prompt: 'Say hello.' } })
    expect(result).toMatchObject({
      content: [{ type: 'text', text: 'Hello from the agent.' }],
      structuredContent: { state: 'done', text: 'Hello from the agent.' },
    })
    expect(result.isError).not.toBe(true)
  })

  it('gives the history and the prompt to the agent', async () => {
    const agent = new TestAgent(['Your name is Ada.'])
    const client = await connect(agent)
    await client.callTool({
      name: 'helper',
      arguments: {
        prompt: 'What is my name?',
        history: [
          { role: 'user', text: 'My name is Ada.' },
          { role: 'assistant', text: 'Hello, Ada.' },
        ],
      },
    })
    expect(agent.inputs[0].turnId).toMatch(/^mcp-\d+$/)
    expect(agent.inputs[0].history.map(m => `${m.role}: ${textOf(m)}`)).toEqual([
      'user: My name is Ada.',
      'assistant: Hello, Ada.',
      'user: What is my name?',
    ])
  })

  it('gives a failed turn as an error result', async () => {
    const client = await connect(new TestAgent(['Part '], 'error'))
    const result = await client.callTool({ name: 'helper', arguments: { prompt: 'Hi' } })
    expect(result).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'The agent failed.' }],
    })
  })

  it('refuses a call with no prompt', async () => {
    const client = await connect(new TestAgent([]))
    const result = await client.callTool({ name: 'helper', arguments: {} })
    expect(result).toMatchObject({ isError: true })
  })

  it('sends the text as progress notifications', async () => {
    const client = await connect(new TestAgent(['Hello ', 'there.']))
    const messages: string[] = []
    await client.callTool({ name: 'helper', arguments: { prompt: 'Hi' } }, undefined, {
      onprogress: progress => messages.push(progress.message ?? ''),
    })
    expect(messages).toEqual(['Hello ', 'there.'])
  })

  it('stops the turn when the client cancels the call', async () => {
    const agent = new TestAgent(['Wait'], 'hold')
    const client = await connect(agent)
    const controller = new AbortController()
    const call = client.callTool({ name: 'helper', arguments: { prompt: 'Hi' } }, undefined, {
      signal: controller.signal,
      onprogress: () => controller.abort(),
    })
    await expect(call).rejects.toThrow()
    await expect.poll(() => agent.aborted).toBe(true)
  })

  it('works with the Foreman MCP client', async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
    await agentMcpServer(new TestAgent(['Hi.']), { toolName: 'ask_helper' }).connect(serverSide)
    const client = await McpClient.connect(clientSide)
    expect(await client.callTool('ask_helper', { prompt: 'Hello' })).toMatchObject({
      ok: true,
      text: 'Hi.',
    })
    await client.close()
  })
})
