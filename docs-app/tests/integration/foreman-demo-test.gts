import { module, test } from 'qunit'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import {
  ChatHarness,
  FakeSpeechToText,
  LiveryHarness,
  VoiceButtonHarness,
} from '@foreman-ts/test-support'
import ForemanDemo from 'docs-app/components/foreman-demo'
import { demoHarness } from 'docs-app/tests/helpers/demo-harness'

/** The demo plays the recordings with no wait, so the test does not wait for the pace. */
const NO_PACE = 0

module('Integration | the live demo', function (hooks) {
  setupRenderingTest(hooks)

  test('starts in replay mode, with the recorded prompts', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.mode.should.equal('replay')
    await demo.status.should.equal('Replay: recorded answers. No network and no key.')
    await demo.prompts.should.eql(['Weather in Oslo?', 'What is Foreman?'])
    const chat = new ChatHarness(ember())
    await chat.state.should.equal('idle')
    await chat.thread.empty.should.equal('No messages yet.')
  })

  test('replays a recorded turn with a tool call, with no network', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.ask('Weather in Oslo?')
    const chat = new ChatHarness(ember())
    await chat.state.should.equal('idle')
    await chat.thread.turnCount.should.equal(2)
    await chat.thread.authors.should.eql(['Visitor', 'Foreman'])
    const answer = chat.thread.turns.nth(1)
    await answer.state.should.equal('done')
    await answer.toolCalls.name.should.equal('weather')
    await answer.toolCalls.state.should.equal('succeeded')
    await answer.body.should.include('It is sunny in Oslo, 4 °C.')
  })

  test('answers a typed message with the recorded note in replay mode', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const chat = new ChatHarness(ember())
    await chat.composer.write('Write me a poem.')
    await chat.state.should.equal('idle')
    await chat.thread.turnCount.should.equal(2)
    await chat.thread.turns.nth(1).body.should.include('This demo plays recorded answers.')
  })

  test('switches the livery', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    const livery = new LiveryHarness(ember())
    await livery.name.should.equal('foreman')
    await demo.chooseLivery('harbor')
    await livery.name.should.equal('harbor')
  })

  test('sends a spoken message', async function () {
    const speech = new FakeSpeechToText({
      transcripts: [{ text: 'Weather in Oslo?', final: true }],
    })
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} @speech={{speech}} /></template>)
    const button = new VoiceButtonHarness(ember())
    await button.state.should.equal('idle')
    await button.press()
    await button.state.should.equal('listening')
    await button.press()
    const chat = new ChatHarness(ember())
    await chat.thread.turnCount.should.equal(2)
    await chat.thread.bodies.should.include('Weather in Oslo?')
  })

  test('takes a key for live answers, and keeps it in the page', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.chooseSource('openrouter')
    await demo.mode.should.equal('openrouter')
    await demo.canSignIn.should.be.true()
    await demo.status.should.equal('Live: add a key or sign in. The key stays in this page.')
    await demo.enterKey('sk-or-test')
    await demo.status.should.equal(
      'Live: OpenRouter answers. The key goes only to OpenRouter, from this page.',
    )
  })

  test('a recorded scene has no live sources, and the chat scene has them again', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.scene.should.equal('chat')
    await demo.hasSources.should.be.true()
    await demo.chooseScene('Two agents')
    await demo.scene.should.equal('agents')
    await demo.hasSources.should.be.false()
    await demo.status.should.equal('Replay: a recorded session. No network and no key.')
    await demo.chooseScene('Chat')
    await demo.hasSources.should.be.true()
  })

  test('replays a multi-agent turn: two agents answer in order', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.chooseScene('Two agents')
    await demo.prompts.should.eql(['Plan a launch.'])
    const chat = new ChatHarness(ember())
    await chat.agentPicker.mode.should.equal('round-robin')
    await demo.ask('Plan a launch.')
    await chat.state.should.equal('idle')
    await chat.thread.authors.should.eql(['Visitor', 'Planner', 'Critic'])
    await chat.thread.turns.nth(2).body.should.include('Add a date for the rollback.')
  })

  test('regenerates, branches and edits on a recorded session', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.chooseScene('History')
    await demo.ask('Name a color.')
    const chat = new ChatHarness(ember())
    await chat.thread.bodies.should.eql(['Name a color.', 'Blue.'])
    await chat.turnBar.regenerate()
    await chat.thread.bodies.should.eql(['Name a color.', 'Green.'])
    await chat.turnBar.branch.should.equal('2 of 2')
    await chat.turnBar.previousBranch()
    await chat.thread.bodies.should.eql(['Name a color.', 'Blue.'])
    await chat.turnBar.edit()
    await chat.composer.write('Name a fruit.')
    await chat.thread.bodies.should.eql(['Name a fruit.', 'A pear.'])
  })

  test('renders a generative UI part with Marquetry', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.chooseScene('Generative UI')
    await demo.ask('Show the forecast.')
    const answer = new ChatHarness(ember()).thread.turns.nth(1)
    await answer.state.should.equal('done')
    await answer.uiParts.should.equal(1)
    await answer.text.should.include('Friday')
  })

  test('asks for an approval, then a form step', async function () {
    await render(<template><ForemanDemo @paceMs={{NO_PACE}} /></template>)
    const demo = demoHarness()
    await demo.chooseScene('Approvals')
    await demo.ask('Book a room.')
    const chat = new ChatHarness(ember())
    const answer = chat.thread.turns.nth(1)
    await answer.state.should.equal('awaitingHuman')
    await answer.approvals.kind.should.equal('approval')
    await answer.approvals.prompt.should.equal('Run book_room?')
    await answer.approvals.approve()
    await answer.toolCalls.state.should.equal('succeeded')
    const form = answer.approvals.nth(1)
    await form.kind.should.equal('form')
    await form.fill('Name', 'Ana')
    await form.fill('Day', 'Friday')
    await form.submit()
    await answer.state.should.equal('done')
    await answer.body.should.include('Room 4 is yours, Ana, on Friday.')
    await chat.state.should.equal('idle')
  })
})
