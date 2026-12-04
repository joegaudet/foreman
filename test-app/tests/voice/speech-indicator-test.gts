// SpeechIndicator: the audio-reactive indicator. ManualFrames stands in for the animation
// frames, and the fake sources stand in for the microphone and the output.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render, settled } from '@ember/test-helpers'
import { testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { SpeechIndicator } from '@foreman-ts/ember'
import type { SpeechIndicatorSlotSignature } from '@foreman-ts/ember'
import { VoiceSession } from '@foreman-ts/voice'
import type { TOC } from '@ember/component/template-only'
import {
  FakeAmplitudeSource,
  FakeMediaQuery,
  FakeSpeechToText,
  FakeTextToSpeech,
  ForemanHarness,
  ManualFrames,
  SpeechIndicatorHarness,
} from '@foreman-ts/test-support'

/** A host component for the slot: it shows the state and the level that it gets. */
const HostIndicator: TOC<SpeechIndicatorSlotSignature> = <template>
  <span data-test-host-indicator>{{@state}}</span>
</template>

function setup(level = 0.6) {
  const microphone = new FakeAmplitudeSource(level)
  const output = new FakeAmplitudeSource(0.9)
  const session = new VoiceSession({
    stt: new FakeSpeechToText({ amplitude: microphone }),
    tts: new FakeTextToSpeech({ amplitude: output, autoFinish: false }),
  })
  return { session, microphone, output, frames: new ManualFrames() }
}

module('Voice | SpeechIndicator', function (hooks) {
  setupRenderingTest(hooks)

  test('shows the level of the microphone on each frame while it listens', async function () {
    const { session, microphone, frames } = setup()
    await render(
      <template>
        <SpeechIndicator
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @frames={{frames}}
          @reducedMotion={{false}}
        />
      </template>,
    )
    const indicator = new SpeechIndicatorHarness(ember())
    await indicator.preset.should.equal('orb')
    await indicator.state.should.equal('idle')
    await indicator.label.should.equal('Voice is off')
    await indicator.level.should.equal(0)
    await session.listen()
    await settled()
    await indicator.state.should.equal('listening')
    await indicator.label.should.equal('Listening')
    frames.tick()
    await indicator.level.should.equal(0.6)
    microphone.set(0.25)
    frames.tick()
    await indicator.level.should.equal(0.25)
  })

  test('shows the level of the output while it speaks', async function () {
    const { session, frames } = setup()
    await render(
      <template>
        <SpeechIndicator
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @preset="bars"
          @frames={{frames}}
          @reducedMotion={{false}}
        />
      </template>,
    )
    const indicator = new SpeechIndicatorHarness(ember())
    void session.speak('Hello')
    await settled()
    await indicator.state.should.equal('speaking')
    await indicator.preset.should.equal('bars')
    frames.tick()
    await indicator.level.should.equal(0.9)
  })

  test('has the ring and the waveform presets', async function () {
    const { session, frames } = setup(0.5)
    await render(
      <template>
        <SpeechIndicator
          data-test-ring
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @preset="ring"
          @frames={{frames}}
          @reducedMotion={{false}}
        />
        <SpeechIndicator
          data-test-waveform
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @preset="waveform"
          @frames={{frames}}
          @reducedMotion={{false}}
        />
      </template>,
    )
    const ring = SpeechIndicatorHarness.at(ember(), testId('ring'))
    const waveform = SpeechIndicatorHarness.at(ember(), testId('waveform'))
    await ring.preset.should.equal('ring')
    await waveform.preset.should.equal('waveform')
    await session.listen()
    await settled()
    frames.tick()
    await ring.level.should.equal(0.5)
    await waveform.level.should.equal(0.5)
  })

  test('with reduced motion, it does not animate and shows a fixed level for the state', async function () {
    const { session, frames } = setup()
    await render(
      <template>
        <SpeechIndicator
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @frames={{frames}}
          @reducedMotion={{true}}
        />
      </template>,
    )
    const indicator = new SpeechIndicatorHarness(ember())
    await indicator.isReducedMotion.should.equal(true)
    await session.listen()
    await settled()
    await indicator.level.should.equal(0.5)
    frames.tick()
    await indicator.level.should.equal(0.5)
  })

  test('renders a host component in the slot, with the state and the amplitude', async function () {
    const { session, frames } = setup()
    await render(
      <template>
        <SpeechIndicator
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @component={{HostIndicator}}
          @frames={{frames}}
        />
      </template>,
    )
    const indicator = new SpeechIndicatorHarness(ember())
    const host = ForemanHarness.at(ember(), testId('host-indicator'))
    await indicator.preset.should.equal('custom')
    await host.text.should.equal('idle')
    await session.listen()
    await settled()
    await host.text.should.equal('listening')
  })
  test('stops and starts the animation when prefers-reduced-motion changes', async function () {
    const { session, microphone, frames } = setup(0.8)
    const motion = new FakeMediaQuery(false)
    await render(
      <template>
        <SpeechIndicator
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @frames={{frames}}
          @matchMedia={{motion.matchMedia}}
        />
      </template>,
    )
    const indicator = new SpeechIndicatorHarness(ember())
    await indicator.isReducedMotion.should.equal(false)
    await session.listen()
    await settled()
    frames.tick()
    await indicator.level.should.equal(0.8)

    motion.set(true)
    await settled()
    await indicator.isReducedMotion.should.equal(true)
    await indicator.level.should.equal(0.5)
    microphone.set(0.2)
    frames.tick()
    await indicator.level.should.equal(0.5)

    motion.set(false)
    await settled()
    await indicator.isReducedMotion.should.equal(false)
    frames.tick()
    await indicator.level.should.equal(0.2)
  })
  test('puts its CSS in a style element with the nonce, for a strict CSP', async function () {
    const { session, frames } = setup()
    await render(
      <template>
        <SpeechIndicator
          @machine={{session.machine}}
          @amplitude={{session.amplitude}}
          @preset="bars"
          @frames={{frames}}
          @nonce="n0nce-1"
        />
      </template>,
    )
    const indicator = new SpeechIndicatorHarness(ember())
    await indicator.styleNonce.should.equal('n0nce-1')
    await indicator.preset.should.equal('bars')
  })
})
