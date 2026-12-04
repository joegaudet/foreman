// VoiceButton: push to talk, toggle and duplex, driven by the voice machine.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render, settled } from '@ember/test-helpers'
import { tracked } from '@glimmer/tracking'
import { testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { VoiceButton } from '@foreman-ts/ember'
import { VoiceSession, openAIRealtime } from '@foreman-ts/voice'
import {
  FakePcmMicrophone,
  FakePcmPlayer,
  FakeSpeechToText,
  FakeTextToSpeech,
  FakeWebSocket,
  ForemanHarness,
  RECORDED_PHRASE,
  VoiceButtonHarness,
} from '@foreman-ts/test-support'

/** The last transcript, shown in the test page. */
class Heard {
  @tracked text = ''
  take = (text: string) => {
    this.text = text
  }
}

const heard = () => ForemanHarness.at(ember(), testId('heard'))

/** 100 ms of answer audio, as OpenAI Realtime sends it. */
const ANSWER_AUDIO = btoa('\u0000'.repeat(4800))

module('Voice | VoiceButton', function (hooks) {
  setupRenderingTest(hooks)

  test('toggle: one press listens, the next press sends the transcript', async function () {
    const said = new Heard()
    const session = new VoiceSession({ stt: new FakeSpeechToText(), onTranscript: said.take })
    await render(
      <template>
        <VoiceButton @session={{session}} @mode="toggle" />
        <p data-test-heard>{{said.text}}</p>
      </template>,
    )
    const button = new VoiceButtonHarness(ember())
    await button.mode.should.equal('toggle')
    await button.state.should.equal('idle')
    await button.label.should.equal('Start talking')
    await button.isPressed.should.equal(false)
    await button.press()
    await button.state.should.equal('listening')
    await button.isPressed.should.equal(true)
    await button.label.should.equal('Stop and send')
    await button.press()
    await button.state.should.equal('idle')
    await heard().text.should.equal(RECORDED_PHRASE)
  })

  test('push to talk: a press holds the microphone open, and the reply is spoken', async function () {
    const tts = new FakeTextToSpeech({ autoFinish: false })
    const session = new VoiceSession({
      stt: new FakeSpeechToText(),
      tts,
      onTranscript: () => 'A table for two at seven.',
    })
    await render(<template><VoiceButton @session={{session}} /></template>)
    const button = new VoiceButtonHarness(ember())
    await button.mode.should.equal('push-to-talk')
    await button.label.should.equal('Hold to talk')
    await button.press()
    await button.state.should.equal('speaking')
    await button.label.should.equal('Stop speaking')
    await button.press()
    await button.state.should.equal('idle')
  })

  test('push to talk with the keyboard: Space holds the microphone open', async function () {
    const said = new Heard()
    const session = new VoiceSession({ stt: new FakeSpeechToText(), onTranscript: said.take })
    await render(
      <template>
        <VoiceButton @session={{session}} @mode="push-to-talk" />
        <p data-test-heard>{{said.text}}</p>
      </template>,
    )
    const button = new VoiceButtonHarness(ember())
    await button.pressKey(' ')
    await button.state.should.equal('idle')
    await heard().text.should.equal(RECORDED_PHRASE)
  })

  test('duplex: connects, speaks, the user barges in, and the next press ends the chat', async function () {
    const sockets = FakeWebSocket.sockets()
    const player = new FakePcmPlayer()
    const session = new VoiceSession({
      realtime: openAIRealtime({ apiKey: 'ek_test', socket: sockets.factory }),
      pcmMicrophone: new FakePcmMicrophone(),
      pcmPlayer: player,
    })
    await render(<template><VoiceButton @session={{session}} @mode="duplex" /></template>)
    const button = new VoiceButtonHarness(ember())
    await button.label.should.equal('Start voice chat')
    await button.press()
    await button.state.should.equal('connecting')
    await button.isEnabled.should.equal(false)
    sockets.last?.open()
    await settled()
    await button.state.should.equal('listening')
    await button.isPressed.should.equal(true)
    await button.label.should.equal('End voice chat')
    sockets.last?.receive({ type: 'response.created', response: { id: 'r1' } })
    sockets.last?.receive({
      type: 'response.output_audio.delta',
      item_id: 'a1',
      delta: ANSWER_AUDIO,
    })
    await settled()
    await button.state.should.equal('speaking')
    sockets.last?.receive({ type: 'input_audio_buffer.speech_started' })
    await settled()
    await button.state.should.equal('listening')
    await button.press()
    await button.state.should.equal('idle')
    await button.isPressed.should.equal(false)
  })

  test('shows an error, and the next press tries again', async function () {
    const session = new VoiceSession({ stt: new FakeSpeechToText({ error: 'No microphone' }) })
    await render(<template><VoiceButton @session={{session}} @mode="toggle" /></template>)
    const button = new VoiceButtonHarness(ember())
    await button.error.should.be.null()
    await button.press()
    await button.state.should.equal('error')
    await button.error.should.equal('No microphone')
    await button.label.should.equal('Try again')
    await button.press()
    await button.state.should.equal('idle')
    await button.error.should.be.null()
  })
  test('binds no style attribute, so a strict CSP does not refuse it', async function () {
    const session = new VoiceSession({ stt: new FakeSpeechToText({ error: 'No microphone' }) })
    await render(<template><VoiceButton @session={{session}} @mode="toggle" /></template>)
    const button = new VoiceButtonHarness(ember())
    await button.press()
    await button.error.should.equal('No microphone')
    await button.styleAttributes.should.eql([])
  })
})
