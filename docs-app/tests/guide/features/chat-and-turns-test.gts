// The samples of features/chat-and-turns.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Chat, ChatSession, LocalConnection } from '@foreman-ts/ember'
import { ChatHarness, ConnectionHarness, FakeChatConnection } from '@foreman-ts/test-support'
import { ScriptedAgent } from '@foreman-ts/core/contract'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { value } from 'docs-app/tests/helpers/values'

const user = { id: 'ana', name: 'Ana' }
const planner = { id: 'planner', name: 'Planner' }
const coder = { id: 'coder', name: 'Coder' }
const turnOf = (id: string) => ({ data: { type: 'turn', id } })

/** A started session on a fake server, with the chat rendered. */
async function chatOn(options: Partial<ConstructorParameters<typeof ChatSession>[0]> = {}) {
  const fake = new FakeChatConnection({ session: 's1', settle: settled })
  const session = new ChatSession({
    id: 's1',
    user,
    connection: fake,
    agents: [planner],
    ...options,
  })
  session.start()
  await render(<template><Chat @session={{session}} /></template>)
  return {
    fake,
    session,
    chat: new ChatHarness(ember()),
    server: new ConnectionHarness(ember(), fake),
  }
}

module('Guide | features | chat and turns', function (hooks) {
  setupRenderingTest(hooks)

  test('a local connection runs the agent in the page', async function () {
    const agent = new ScriptedAgent('planner', [[{ text: 'Step one.' }]])

    const connection = new LocalConnection({
      session: 'session-1',
      user: 'ana',
      agent: 'planner',
      agentFor: () => agent, // the core Agent that answers, for example a LoopAgent
    })

    const session = ChatSession.for(this, {
      id: 'session-1',
      user: { id: 'ana', name: 'Ana' },
      connection, // a ChatConnection (see the table)
      agents: [
        { id: 'planner', name: 'Planner', persona: { name: 'Ada', accent: '#2563eb' } },
        { id: 'coder', name: 'Coder' },
      ],
      skills: [{ id: 'style', name: 'Style', description: 'Ours.', pinned: true, enabled: true }],
      tools: { now: () => new Date().toISOString() }, // tools that run in this client
    })

    const ChatPage = <template>
      <Chat @session={{session}} as |c|>
        <c.Thread />
        {{#if c.commandError}}
          <p role='alert'>{{c.commandError}}</p>
        {{/if}}
        <c.TurnBar />
        <c.Composer />
      </Chat>
    </template>

    await render(ChatPage)
    const chat = new ChatHarness(ember())
    await chat.composer.write('Make a plan.')
    await connection.settled()
    await settled()
    await chat.thread.bodies.should.eql(['Make a plan.', 'Step one.'])
    await chat.thread.turns.nth(1).author.should.equal('Ada')
  })

  test('a local connection refuses the commands that need a server', async function () {
    const agent = new ScriptedAgent('planner', [])
    const connection = new LocalConnection({
      session: 's1',
      user: 'ana',
      agent: 'planner',
      agentFor: () => agent,
    })
    const session = new ChatSession({
      id: 's1',
      user,
      connection,
      agents: [planner],
      skills: [{ id: 'style', name: 'Style', description: 'Ours.', pinned: false, enabled: true }],
    }).start()
    await session.toggleSkill('style', false)
    await value(() => session.commandError).read.should.match(/cannot do “skill”/)
  })

  test('stop names the agent turn that runs', async function () {
    const { fake, chat, server } = await chatOn()
    await fake.userTurn({ id: 'u1', by: 'ana', text: 'Hi' })
    await fake.agentTurn({ id: 'a1', by: 'planner', parent: 'u1', state: 'streaming' })
    await fake.session$('submit', ['planner'])
    await chat.turnBar.stop()
    await server.lastCommand.should.eql({ type: 'stop', turn: 'a1' })
  })

  test('a round-robin message names each selected agent and the mode', async function () {
    const { fake, chat, server } = await chatOn({ agents: [planner, coder] })
    await fake.resource({ type: 'session', id: 's1', attributes: { mode: 'round-robin' } })
    await chat.agentPicker.toggle('Coder')
    await chat.composer.write('Review this.')
    await server.lastCommand.should.eql({
      type: 'message',
      text: 'Review this.',
      parent: null,
      agents: ['planner', 'coder'],
      mode: 'round-robin',
      attachments: [],
    })
  })

  test('the composer keeps the bytes of an attachment for the upload', async function () {
    const { chat, server } = await chatOn()
    await chat.composer.attach(new File(['Ten notes.'], 'notes.txt', { type: 'text/plain' }))
    await chat.composer.write('See the notes.')
    await server.uploads.should.eql(['notes.txt'])
  })

  test('a skill toggle sends the skill lists of the session', async function () {
    const skills = [
      {
        id: 'style',
        name: 'House style',
        description: 'Our style.',
        pinned: false,
        enabled: false,
      },
    ]
    const { chat, server } = await chatOn({ skills })
    await chat.skillsPanel.toggle('House style')
    await server.lastCommand.should.eql({
      type: 'skill',
      skill: 'style',
      enabled: true,
      skills: { enabled: ['House style'], disabled: [] },
    })
  })

  test('the turn bar shows the cost of the session', async function () {
    const { fake, chat } = await chatOn()
    const usage = {
      inputTokens: 18200,
      outputTokens: 2150,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    }
    await fake.resource({ type: 'session', id: 's1', attributes: { usage, costUsd: 0.04 } })
    await chat.turnBar.sessionCost.should.equal('Session: $0.04, 18,200 in, 2,150 out')
  })

  test('a form step is a Formwright form', async function () {
    const { fake, chat, server } = await chatOn()
    await fake.userTurn({ id: 'u1', by: 'ana', text: 'Book a room.' })
    await fake.agentTurn({ id: 'a1', by: 'planner', parent: 'u1', state: 'awaitingHuman' })
    await fake.resource({
      type: 'approval',
      id: 'p1',
      attributes: { kind: 'form', prompt: 'Where to?', options: ['City'], state: 'pending' },
      relationships: { turn: turnOf('a1') },
    })
    const step = chat.thread.turns.nth(1).approvals
    await step.kind.should.equal('form')
    await step.fill('City', 'Halifax')
    await step.submit()
    await server.lastCommand.should.eql({
      type: 'answer',
      approval: 'p1',
      answer: { City: 'Halifax' },
    })
  })
})
