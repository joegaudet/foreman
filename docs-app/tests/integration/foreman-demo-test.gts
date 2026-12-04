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
})
