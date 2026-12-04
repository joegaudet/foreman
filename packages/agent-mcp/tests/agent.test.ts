import { describe, expect, it } from 'vitest'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import type {
  AgentEvent,
  ApprovalRequest,
  FormRequest,
  RunOptions,
  TurnInput,
  TurnResult,
} from '@foreman-ts/core'
import type { ContractContext } from '@foreman-ts/core/contract'
import {
  CONTRACT,
  ScriptedAgent,
  agentContract,
  contractScript,
  contractTool,
} from '@foreman-ts/core/contract'
import { McpAgent, McpClient, agentMcpServer } from '../src/index.ts'
import type { McpConnectOptions } from '../src/index.ts'

/** A server whose tool asks for a city with a form elicitation, and gives the answer. */
function formServer() {
  const server = new Server({ name: 'forms', version: '1.0.0' }, { capabilities: { tools: {} } })
  server.setRequestHandler(CallToolRequestSchema, async () => {
    const answer = await server.elicitInput({
      mode: 'form',
      message: 'Which city?',
      requestedSchema: { type: 'object', properties: { city: { type: 'string' } } },
    })
    return {
      content: [{ type: 'text', text: `${answer.action} ${JSON.stringify(answer.content)}` }],
    }
  })
  return server
}

/** A scripted agent that keeps the signal of its last turn. */
class SignalAgent extends ScriptedAgent {
  signal: AbortSignal | undefined
  override run(input: TurnInput, options: RunOptions = {}) {
    this.signal = options.signal
    return super.run(input, options)
  }
}

/** An McpAgent on the MCP server of a scripted agent, over an in-memory transport. */
function servedAgent(served: ScriptedAgent) {
  const server = agentMcpServer(served, { toolName: 'ask' })
  const agent = new McpAgent({
    name: 'remote',
    tool: 'ask',
    connect: async (options: McpConnectOptions) => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
      await server.connect(serverSide)
      return McpClient.connect(clientSide, undefined, options)
    },
  })
  return { agent, server }
}

function contractSubject(context: ContractContext) {
  const served = new ScriptedAgent('served', [contractScript(context.scenario)], {
    tools: context.tools,
  })
  const { agent, server } = servedAgent(served)
  return {
    agent,
    received: () => served.received,
    dispose: async () => {
      await agent.close()
      await server.close()
    },
  }
}

async function collect(stream: AsyncIterable<AgentEvent>) {
  const events: AgentEvent[] = []
  for await (const event of stream) events.push(event)
  const done = events.at(-1)
  if (done?.type !== 'done') throw new Error('no done event')
  return { events, result: done.result satisfies TurnResult }
}

const prompt = { role: 'user' as const, content: [{ type: 'text' as const, text: 'Hi' }] }

describe('McpAgent', () => {
  describe('the agent contract suite, on the MCP server of a scripted agent', () => {
    for (const c of agentContract({
      create: contractSubject,
      scenarios: ['text', 'history', 'error', 'cancel', 'approval'],
    }))
      it(c.name, c.run)
  })

  it('streams the text of the remote turn from the progress notifications', async () => {
    const { agent } = servedAgent(new ScriptedAgent('served', [contractScript('text')]))
    const { events, result } = await collect(agent.run({ turnId: 't1', history: [prompt] }))
    expect(events.flatMap(event => (event.type === 'text-delta' ? [event.text] : []))).toEqual([
      'Hello ',
      'from the agent.',
    ])
    expect(result.state).toBe('done')
    await agent.close()
  })

  it('maps an approval elicitation to the approve function, and the remote call runs', async () => {
    const served = new ScriptedAgent('served', [contractScript('approval')], {
      tools: [contractTool('ask')],
    })
    const { agent } = servedAgent(served)
    const asked: ApprovalRequest[] = []
    const { events, result } = await collect(
      agent.run(
        { turnId: 't1', history: [prompt] },
        {
          approve: async request => {
            asked.push(request)
            return { approved: true }
          },
        },
      ),
    )
    expect(asked).toMatchObject([
      { toolCall: 'call-1', name: CONTRACT.toolName, arguments: CONTRACT.toolArguments },
    ])
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'machine', machine: 'tool-call', event: 'approve' }),
    )
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'machine', machine: 'tool-call', event: 'succeed' }),
    )
    expect(result.state).toBe('done')
    await agent.close()
  })

  it('stops the remote turn when the signal aborts', async () => {
    const served = new SignalAgent('served', [contractScript('cancel')])
    const { agent } = servedAgent(served)
    const controller = new AbortController()
    const events: AgentEvent[] = []
    for await (const event of agent.run(
      { turnId: 't1', history: [prompt] },
      { signal: controller.signal },
    )) {
      events.push(event)
      if (event.type === 'text-delta') controller.abort()
    }
    expect(events.at(-1)).toMatchObject({ type: 'done', result: { state: 'cancelled' } })
    await expect.poll(() => served.signal?.aborted).toBe(true)
    await agent.close()
  })

  it('makes a form elicitation a form step of the turn', async () => {
    const server = formServer()
    const agent = new McpAgent({
      name: 'remote',
      tool: 'ask',
      connect: async options => {
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
        await server.connect(serverSide)
        return McpClient.connect(clientSide, undefined, options)
      },
    })
    const forms: FormRequest[] = []
    const { events, result } = await collect(
      agent.run(
        { turnId: 't1', history: [prompt] },
        {
          form: async request => {
            forms.push(request)
            return { submitted: true, values: { city: 'Paris' } }
          },
        },
      ),
    )
    expect(forms).toMatchObject([{ prompt: 'Which city?', fields: ['city'] }])
    expect(events).toContainEqual(
      expect.objectContaining({ machine: 'turn', event: 'requestHuman', args: ['form'] }),
    )
    expect(result.messages.at(-1)?.message.content).toEqual([
      { type: 'text', text: 'accept {"city":"Paris"}' },
    ])
    await agent.close()
  })

  it('declines a form elicitation when the person does not submit it', async () => {
    const server = formServer()
    const agent = new McpAgent({
      name: 'remote',
      tool: 'ask',
      connect: async options => {
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
        await server.connect(serverSide)
        return McpClient.connect(clientSide, undefined, options)
      },
    })
    const { result } = await collect(
      agent.run({ turnId: 't1', history: [prompt] }, { form: async () => ({ submitted: false }) }),
    )
    expect(result.messages.at(-1)?.message.content).toEqual([
      { type: 'text', text: 'decline undefined' },
    ])
    await agent.close()
  })

  it('gives a form elicitation to the elicit function of the config', async () => {
    const server = formServer()
    const forms: unknown[] = []
    const agent = new McpAgent({
      name: 'remote',
      tool: 'ask',
      connect: async options => {
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
        await server.connect(serverSide)
        return McpClient.connect(clientSide, undefined, options)
      },
      elicit: async request => {
        forms.push(request)
        return { action: 'accept', content: { city: 'Paris' } }
      },
    })
    const { result } = await collect(agent.run({ turnId: 't1', history: [prompt] }))
    expect(forms).toMatchObject([{ message: 'Which city?' }])
    expect(result.messages.at(-1)?.message.content).toEqual([
      { type: 'text', text: 'accept {"city":"Paris"}' },
    ])
    await agent.close()
  })
})
