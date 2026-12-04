// The indicator with the colors and the shape of a livery (CSS custom properties), and a host
// component in the slot that gets the state and the amplitude.
import Component from '@glimmer/component'
import type { TOC } from '@ember/component/template-only'
import { machine } from '@switchyard-ts/ember'
import { SpeechIndicator } from '@foreman-ts/ember'
import type { SpeechIndicatorSlotSignature } from '@foreman-ts/ember'
import { VoiceMachine } from '@foreman-ts/voice'
import { FakeAmplitudeSource } from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import Canvas from '../support/canvas.gts'

/** A host indicator: a badge with the state. A livery can give any component. */
const StateBadge: TOC<SpeechIndicatorSlotSignature> = <template>
  <span data-test-state-badge class="story-state-badge">{{@state}}</span>
</template>

export class IndicatorLiveryDemo extends Component {
  voice = machine(this, new VoiceMachine())
  amplitude = new FakeAmplitudeSource(0.7)
  listening = this.voice.listen()

  <template>
    <Canvas data-test-foreman data-state={{this.voice.value}}>
      {{! The class sets the custom properties of a livery: the color and the shape. }}
      <div class="story-row story-row-wide story-indicator-livery">
        <SpeechIndicator
          data-test-square
          @machine={{this.voice}}
          @amplitude={{this.amplitude}}
          @preset="bars"
          @reducedMotion={{true}}
        />
        <SpeechIndicator
          data-test-custom
          @machine={{this.voice}}
          @amplitude={{this.amplitude}}
          @component={{StateBadge}}
        />
      </div>
      <p class="story-plain">The livery sets the color, the shape and the size of the indicator.</p>
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/SpeechIndicator/Livery and slot',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const demo = new VoiceDemoHarness(env)
    await demo.indicator('square').isReducedMotion.should.equal(true)
    await demo.indicator('square').level.should.equal(0.5)
    await demo.indicator('custom').preset.should.equal('custom')
    await demo.indicator('custom').text.should.equal('listening')
  },
}

export const template = <template><IndicatorLiveryDemo /></template>
