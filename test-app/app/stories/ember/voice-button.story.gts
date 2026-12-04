// VoiceButton in toggle mode: one press listens, the next press sends the transcript. The
// speech to text is FakeSpeechToText with a recorded transcript, so the story needs no
// microphone.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { VoiceButton } from '@foreman-ts/ember'
import { VoiceSession } from '@foreman-ts/voice'
import { FakeSpeechToText, RECORDED_PHRASE } from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'

export class VoiceButtonDemo extends Component {
  @tracked heard = ''
  session = new VoiceSession({
    stt: new FakeSpeechToText(),
    onTranscript: text => {
      this.heard = text
    },
  })

  <template>
    <section
      data-test-foreman
      data-state={{this.session.state}}
      style="display: grid; gap: 0.75rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      <VoiceButton @session={{this.session}} @mode="toggle" />
      <p>You said: <span data-test-heard>{{this.heard}}</span></p>
    </section>
  </template>
}

export const story = {
  name: 'Voice/VoiceButton',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: as in Machines/Turn, the checks use a second harness on the same env, because
    // the step wrapper of @jig-ts/harnessed 0.2.0 returns promises with no `should`.
    const demo = new VoiceDemoHarness(env)
    const button = demo.button()
    await button.state.should.equal('idle')
    await button.press()
    await button.state.should.equal('listening')
    await button.isPressed.should.equal(true)
    await button.press()
    await button.state.should.equal('idle')
    await demo.heard.should.equal(RECORDED_PHRASE)
  },
}

export const template = <template><VoiceButtonDemo /></template>
