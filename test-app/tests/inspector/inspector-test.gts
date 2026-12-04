import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Inspector } from '@foreman-ts/inspector'
import { InspectorHarness } from '@foreman-ts/test-support'
import { sendTurn, setupInspector, usage } from './setup.ts'
import type { InspectorSetup } from './setup.ts'

/** A user question and an agent answer with usage, cost and timed events. */
async function answer(s: InspectorSetup): Promise<void> {
  await sendTurn(s.fake, { id: 'u1', author: 'user', by: 'ana', text: 'Name a color.' })
  await sendTurn(s.fake, {
    id: 'a1',
    author: 'agent',
    by: 'planner',
    parent: 'u1',
    state: 'pending',
    usage: usage(1200, 30, 800),
    costUsd: 0.0042,
  })
  await s.clock.advance(200).turn$('a1', 'stream')
  await s.clock.advance(300).delta('a1', 'Re')
  await s.clock.advance(300).delta('a1', 'd.')
  await s.clock.advance(700).turn$('a1', 'finish')
}

module('Inspector | Inspector', function (hooks) {
  setupRenderingTest(hooks)
  let s: InspectorSetup
  hooks.afterEach(function () {
    s.session.stop()
  })

  test('shows the state of an empty session', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await inspector.state.should.equal('turns')
    await inspector.tab.should.equal('turns')
    await inspector.summary.cells.should.eql({
      state: 'idle',
      mode: 'strict',
      holder: 'Nobody',
      turns: '0',
      tokens: '0 in, 0 out',
      cache: '0 read, 0 written (None)',
      cost: '$0.00',
    })
    await inspector.turns.empty.should.equal('The session has no turns.')
  })

  test('shows each turn with its tokens, cache reads, cost and latency', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await answer(s)
    await inspector.turns.list.should.eql([
      {
        turn: '#1',
        author: 'Ana',
        state: 'done',
        tokens: 'None',
        cache: 'None',
        cost: 'None',
        latency: 'None',
      },
      {
        turn: '#2',
        author: 'Ada',
        state: 'done',
        tokens: '1,200 in, 30 out',
        cache: '800 read (67%)',
        cost: '$0.0042',
        latency: '1.5 s',
      },
    ])
    await inspector.turns.totals.should.eql({
      label: 'Total',
      tokens: '1,200 in, 30 out',
      cache: '800 read (67%)',
      cost: '$0.0042',
      latency: '1.5 s',
    })
    await inspector.summary.cells.should.eql({
      state: 'idle',
      mode: 'strict',
      holder: 'Nobody',
      turns: '2',
      tokens: '1,200 in, 30 out',
      cache: '800 read, 0 written (67%)',
      cost: '$0.0042',
    })
  })

  test('shows a running turn, and the holder of the turn', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, { id: 'a1', author: 'agent', by: 'planner', state: 'pending' })
    await s.clock.session$('submit', ['planner'])
    await s.clock.advance(100).turn$('a1', 'stream')
    const row = inspector.turns.rows.nth(0)
    await row.cells.should.eql({
      turn: '#1',
      author: 'Ada',
      state: 'streaming',
      tokens: 'None',
      cache: 'None',
      cost: 'None',
      latency: 'Running',
    })
    await inspector.summary.cells.should.eql({
      state: 'agentTurn',
      mode: 'strict',
      holder: 'Ada',
      turns: '1',
      tokens: '0 in, 0 out',
      cache: '0 read, 0 written (None)',
      cost: '$0.00',
    })
    await s.clock.advance(400).turn$('a1', 'fail', 'The model timed out.')
    await row.cells.should.eql({
      turn: '#1',
      author: 'Ada',
      state: 'error',
      tokens: 'None',
      cache: 'None',
      cost: 'None',
      latency: '500 ms',
    })
  })

  test('opens a turn: its prompt, output, usage, times and tool calls', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, { id: 'u1', author: 'user', by: 'ana', text: 'Find the docs.' })
    await sendTurn(s.fake, {
      id: 'a1',
      author: 'agent',
      by: 'planner',
      parent: 'u1',
      state: 'pending',
      usage: usage(1000, 50, 250, 400),
      costUsd: 0.012,
    })
    await s.fake.resource({
      type: 'tool-call',
      id: 'c1',
      attributes: { name: 'search_docs', arguments: { query: 'router' }, state: 'proposed' },
      relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
    })
    await s.clock.advance(100).turn$('a1', 'stream')
    await s.clock.advance(100).turn$('a1', 'requestTool', 'c1')
    await s.clock.advance(50).toolCall$('c1', 'run')
    await s.clock.advance(250).toolCall$('c1', 'succeed')
    await s.clock.turn$('a1', 'receiveToolResult', 'c1')
    await s.clock.advance(300).delta('a1', 'Here are the docs.')
    await s.clock.advance(1200).turn$('a1', 'finish')

    await inspector.turns.open(1)
    await inspector.state.should.equal('turn')
    await inspector.tab.should.equal('turns')
    const turn = inspector.turn
    await turn.title.should.equal('Turn #2: Ada')
    await turn.fields.should.eql({
      id: 'a1',
      author: 'Ada (agent planner)',
      state: 'done',
      started: '00:00:00.000',
      latency: '2.0 s',
      firstToken: '800 ms',
      inputTokens: '1,000',
      outputTokens: '50',
      cacheRead: '250',
      cacheWrite: '400',
      cacheHitRate: '25%',
      cost: '$0.012',
    })
    await turn.promptMessages.should.eql(['Ana: Find the docs.'])
    await turn.output.should.equal('Here are the docs.')
    await turn.toolCalls.should.eql([
      { id: 'c1', name: 'search_docs', state: 'succeeded', latency: '250 ms' },
    ])
    await turn.back()
    await inspector.state.should.equal('turns')
    await inspector.turns.rows.count.should.equal(2)
  })

  test('shows the prompt of a user turn, and the failure of a turn', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, { id: 'u1', author: 'user', by: 'ana', text: 'Hello.' })
    await sendTurn(s.fake, {
      id: 'a1',
      author: 'agent',
      by: 'coder',
      parent: 'u1',
      state: 'pending',
    })
    await s.clock.advance(100).turn$('a1', 'stream')
    await s.clock.advance(100).turn$('a1', 'fail', 'The model timed out.')
    await inspector.turns.open(0)
    await inspector.turn.title.should.equal('Turn #1: Ana')
    await inspector.turn.promptMessages.should.eql(['Ana: Hello.'])
    await inspector.turn.fields.should.eql({
      id: 'u1',
      author: 'Ana (user ana)',
      state: 'done',
      started: '00:00:00.000',
      latency: 'None',
      firstToken: 'None',
      inputTokens: 'None',
      outputTokens: 'None',
      cacheRead: 'None',
      cacheWrite: 'None',
      cacheHitRate: 'None',
      cost: 'None',
    })
    await inspector.turn.back()
    await inspector.turns.open(1)
    await inspector.turn.title.should.equal('Turn #2: Coder')
    await inspector.turn.error.should.equal('The model timed out.')
    await inspector.turn.output.should.equal('The agent wrote no text.')
    await inspector.turn.toolCallRows.count.should.equal(0)
  })

  test('shows the full history before a turn as its prompt', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, { id: 'u1', author: 'user', by: 'ana', text: 'Hi.' })
    await sendTurn(s.fake, {
      id: 'a1',
      author: 'agent',
      by: 'planner',
      parent: 'u1',
      text: 'Hello.',
    })
    await sendTurn(s.fake, { id: 'u2', author: 'user', by: 'ana', parent: 'a1', text: 'Plan it.' })
    await sendTurn(s.fake, { id: 'a2', author: 'agent', by: 'coder', parent: 'u2', text: 'Done.' })
    await inspector.turns.open(3)
    await inspector.turn.promptMessages.should.eql(['Ana: Hi.', 'Ada: Hello.', 'Ana: Plan it.'])
  })

  test('gives the latency from the start and end times of the turn resource', async function () {
    s = setupInspector({ traced: false })
    const { session } = s
    await render(<template><Inspector @session={{session}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, {
      id: 'a1',
      author: 'agent',
      by: 'planner',
      startedAt: '2026-12-04T00:00:01.000Z',
      endedAt: '2026-12-04T00:00:05.500Z',
    })
    await inspector.turns.rows.nth(0).cells.should.deep.include({ latency: '4.5 s' })
    await inspector.turns.open(0)
    await inspector.turn.fields.should.deep.include({ started: '00:00:01.000', latency: '4.5 s' })
  })

  test('says that the client does not have the prompt of a turn with no user message', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, { id: 'a1', author: 'agent', by: 'planner', text: 'Hi.' })
    await inspector.turns.open(0)
    await inspector.turn.prompt.should.equal('This client does not have the prompt of this turn.')
  })

  test('shows the state of each machine', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, { id: 'a1', author: 'agent', by: 'planner', state: 'pending' })
    await s.fake.resource(
      {
        type: 'tool-call',
        id: 'c1',
        attributes: { name: 'deploy', arguments: {}, state: 'awaitingApproval' },
        relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
      },
      {
        type: 'approval',
        id: 'p1',
        attributes: { kind: 'approval', state: 'open', prompt: 'Deploy?', options: [] },
        relationships: {
          turn: { data: { type: 'turn', id: 'a1' } },
          toolCall: { data: { type: 'tool-call', id: 'c1' } },
        },
      },
    )
    await s.clock.session$('submit', ['planner'])
    await s.clock.turn$('a1', 'stream')
    await s.clock.turn$('a1', 'requestHuman', 'approval')
    await inspector.showMachines()
    await inspector.state.should.equal('machines')
    await inspector.tab.should.equal('machines')
    await inspector.machines.list.should.eql([
      { machine: 'session', id: 's1', state: 'agentTurn', detail: 'mode strict, holder planner' },
      { machine: 'outbox', id: 's1', state: 'online', detail: '0 queued' },
      { machine: 'composer', id: 's1', state: 'compose', detail: 'None' },
      { machine: 'turn', id: 'a1', state: 'awaitingHuman', detail: 'human step approval' },
      { machine: 'tool-call', id: 'c1', state: 'awaitingApproval', detail: 'deploy' },
      { machine: 'approval', id: 'p1', state: 'open', detail: 'approval' },
    ])
    await s.fake.online(false)
    await inspector.machines.rows.nth(1).cells.should.eql({
      machine: 'outbox',
      id: 's1',
      state: 'offline',
      detail: '0 queued',
    })
    await inspector.showTurns()
    await inspector.state.should.equal('turns')
  })

  test('shows the last events, the newest first, and the refused events', async function () {
    s = setupInspector({ trace: { limit: 2 } })
    const { session, trace } = s
    await render(<template><Inspector @session={{session}} @trace={{trace}} /></template>)
    const inspector = new InspectorHarness(ember())
    await inspector.showEvents()
    await inspector.state.should.equal('events')
    await inspector.events.note.should.equal('The trace has no events yet.')
    await s.clock.session$('submit', ['planner'])
    await s.clock.advance(1250).turn$('a1', 'stream')
    await s.clock.advance(5).delta('a1', 'Hello')
    await inspector.events.note.should.equal('The trace read 3 events. It keeps the last 2.')
    await inspector.events.list.should.eql([
      { seq: '1002', time: '00:00:01.255', type: 'token.delta', summary: 'a1: 5 characters' },
      { seq: '1001', time: '00:00:01.250', type: 'machine', summary: 'turn a1: stream' },
    ])
    await s.fake.emitRaw({ v: 1, type: 'nonsense' })
    await s.clock.emit({ type: 'error', code: 'lost', message: 'The stream stopped.' })
    await inspector.events.refused.should.have.length(1)
    await inspector.events.streamError.should.equal('lost: The stream stopped.')
  })

  test('takes the times from the session events with no trace, and shows no events', async function () {
    s = setupInspector({ traced: false })
    const { session } = s
    await render(<template><Inspector @session={{session}} /></template>)
    const inspector = new InspectorHarness(ember())
    await sendTurn(s.fake, { id: 'a1', author: 'agent', by: 'planner', state: 'pending' })
    await s.clock.turn$('a1', 'stream')
    await s.clock.advance(300).turn$('a1', 'finish')
    await inspector.turns.rows.nth(0).cells.should.eql({
      turn: '#1',
      author: 'Ada',
      state: 'done',
      tokens: 'None',
      cache: 'None',
      cost: 'None',
      latency: '300 ms',
    })
    await inspector.showEvents()
    await inspector.events.note.should.equal(
      'The inspector has no trace. Give it a trace to see the events and the times.',
    )
  })

  test('starts on a tab that the host gives', async function () {
    s = setupInspector()
    const { session, trace } = s
    await render(
      <template><Inspector @session={{session}} @trace={{trace}} @tab="machines" /></template>,
    )
    await new InspectorHarness(ember()).state.should.equal('machines')
  })
})
