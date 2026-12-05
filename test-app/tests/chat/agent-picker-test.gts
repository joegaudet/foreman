import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { AgentPicker, Composer } from '@foreman-ts/ember'
import { AgentPickerHarness, ComposerHarness } from '@foreman-ts/test-support'
import { setupSession } from './setup.ts'
import type { Setup } from './setup.ts'

module('Chat | AgentPicker', function (hooks) {
  setupRenderingTest(hooks)
  let s: Setup
  hooks.beforeEach(function () {
    s = setupSession()
  })
  hooks.afterEach(function () {
    s.session.stop()
  })

  test('renders again when a session resource changes only the mode (context only)', async function () {
    const session = s.session
    await render(<template><AgentPicker @session={{session}} /></template>)
    const picker = new AgentPickerHarness(ember())
    await picker.mode.should.equal('strict')
    await s.fake.resource({ type: 'session', id: 's1', attributes: { mode: 'moderator' } })
    await picker.state.should.equal('idle')
    await picker.mode.should.equal('moderator')
    await picker.order.should.equal('Next answer: Planner (the moderator).')
  })

  test('lists the agents, and selects the first one', async function () {
    const session = s.session
    await render(<template><AgentPicker @session={{session}} /></template>)
    const picker = new AgentPickerHarness(ember())
    await picker.agents.should.eql(['Planner', 'Coder', 'Critic'])
    await picker.isSelected('Planner').should.equal(true)
    await picker.isSelected('Coder').should.equal(false)
    await picker.mode.should.equal('strict')
    await picker.order.should.equal('Next answer: Planner.')
  })

  test('asks the server for a new mode, and shows the mode of the session machine', async function () {
    const session = s.session
    await render(<template><AgentPicker @session={{session}} /></template>)
    const picker = new AgentPickerHarness(ember())
    await picker.setMode('round-robin')
    await s.server.lastCommand.should.eql({ type: 'mode', mode: 'round-robin' })
    await s.fake.session$('setMode', 'round-robin')
    await picker.mode.should.equal('round-robin')
  })

  test('changes the mode only while the session is idle', async function () {
    const session = s.session
    await render(<template><AgentPicker @session={{session}} /></template>)
    const picker = new AgentPickerHarness(ember())
    await picker.canSetMode.should.equal(true)
    await s.fake.session$('submit', ['planner'])
    await picker.state.should.equal('agentTurn')
    await picker.canSetMode.should.equal(false)
  })

  test('sends a message to each selected agent in the round robin mode', async function () {
    const session = s.session
    await render(
      <template>
        <AgentPicker @session={{session}} />
        <Composer @session={{session}} />
      </template>,
    )
    const picker = new AgentPickerHarness(ember())
    await s.fake.session$('setMode', 'round-robin')
    await picker.toggle('Critic')
    await picker.toggle('Coder')
    await picker.order.should.equal('Next answers: Planner, Critic, Coder.')
    await new ComposerHarness(ember()).write('Review this.')
    await s.server.lastCommand.should.include({ type: 'message', text: 'Review this.' })
    await s.server.lastCommand.should.deep.include({
      agents: ['planner', 'critic', 'coder'],
      mode: 'round-robin',
    })
  })

  test('sends a message to the moderator only in the moderator mode', async function () {
    const session = s.session
    await render(
      <template>
        <AgentPicker @session={{session}} />
        <Composer @session={{session}} />
      </template>,
    )
    const picker = new AgentPickerHarness(ember())
    await s.fake.session$('setMode', 'moderator')
    await picker.toggle('Coder')
    await picker.order.should.equal('Next answer: Planner (the moderator).')
    await new ComposerHarness(ember()).write('Plan the work.')
    await s.server.lastCommand.should.deep.include({ agents: ['planner'] })
  })

  test('keeps one agent at least', async function () {
    const session = s.session
    await render(<template><AgentPicker @session={{session}} /></template>)
    const picker = new AgentPickerHarness(ember())
    await picker.toggle('Planner')
    await picker.isSelected('Planner').should.equal(true)
  })
})
