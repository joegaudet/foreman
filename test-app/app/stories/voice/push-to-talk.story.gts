// Push to talk, turn by turn: hold the button and speak; on release the transcript goes to the
// agent, and the reply is spoken. The indicator shows the microphone, then the output.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { SpeechIndicator, VoiceButton } from '@foreman-ts/ember'
import { VoiceSession } from '@foreman-ts/voice'
import {
  FakeAmplitudeSource,
  FakeSpeechToText,
  FakeTextToSpeech,
  RECORDED_PHRASE,
} from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'

const REPLY = 'A table for two at seven is booked.'

export class PushToTalkDemo extends Component {
  @tracked heard = ''
  tts = new FakeTextToSpeech({ autoFinish: false, amplitude: new FakeAmplitudeSource(0.7) })
  session = new VoiceSession({
    stt: new FakeSpeechToText({ amplitude: new FakeAmplitudeSource(0.5) }),
    tts: this.tts,
    voice: 'af_heart',
    onTranscript: text => {
      this.heard = text
      return REPLY
    },
  })

  <template>
    <section
      data-test-foreman
      data-state={{this.session.state}}
      style="display: grid; gap: 0.75rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      <div style="display: flex; align-items: center; gap: 1rem">
        <SpeechIndicator
          @machine={{this.session.machine}}
          @amplitude={{this.session.amplitude}}
          @preset="orb"
        />
        <VoiceButton @session={{this.session}} @mode="push-to-talk" />
      </div>
      <p>You said: <span data-test-heard>{{this.heard}}</span></p>
    </section>
  </template>
}

export const story = {
  name: 'Voice/Push to talk',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in Machines/Turn.
    const demo = new VoiceDemoHarness(env)
    await demo.button().label.should.equal('Hold to talk')
    await demo.button().press()
    await demo.heard.should.equal(RECORDED_PHRASE)
    await demo.button().state.should.equal('speaking')
    await demo.indicator().label.should.equal('Speaking')
    await demo.button().press()
    await demo.button().state.should.equal('idle')
  },
}

export const template = <template><PushToTalkDemo /></template>
