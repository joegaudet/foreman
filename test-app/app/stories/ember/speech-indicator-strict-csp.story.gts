// SpeechIndicator under a strict Content Security Policy: the CSS is in one style element with
// the nonce of the host, and the template binds no `style` (ADR 0146).
import Component from '@glimmer/component'
import { machine } from '@switchyard-ts/ember'
import { SpeechIndicator } from '@foreman-ts/ember'
import { VoiceMachine } from '@foreman-ts/voice'
import type { PlayContext } from '@jig-ts/harnessed'
import { FakeAmplitudeSource } from 'test-app/tests/voice/story-fakes'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import Canvas from '../support/canvas.gts'

export class StrictCspDemo extends Component {
  voice = machine(this, new VoiceMachine())
  amplitude = new FakeAmplitudeSource(0.6)
  listening = this.voice.listen()

  <template>
    <Canvas data-test-foreman data-state={{this.voice.value}}>
      <div class="story-row story-row-wide">
        <SpeechIndicator
          @machine={{this.voice}}
          @amplitude={{this.amplitude}}
          @preset="bars"
          @nonce="story-nonce"
          @reducedMotion={{true}}
        />
      </div>
      <p class="story-plain">The style element of the indicator has the nonce of the page.</p>
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/SpeechIndicator/Strict CSP',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const demo = new VoiceDemoHarness(env)
    await demo.indicator().styleNonce.should.equal('story-nonce')
    await demo.indicator().state.should.equal('listening')
    await demo.indicator().level.should.equal(0.5)
  },
}

export const template = <template><StrictCspDemo /></template>
