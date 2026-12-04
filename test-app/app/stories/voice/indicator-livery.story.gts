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

/** A host indicator: a badge with the state. A livery can give any component. */
const StateBadge: TOC<SpeechIndicatorSlotSignature> = <template>
  <span
    data-test-state-badge
    style="padding: 0.25rem 0.5rem; border-radius: var(--radius); background: var(--secondary); color: var(--secondary-foreground); font-size: 0.75rem"
  >{{@state}}</span>
</template>

/** The custom properties that a livery sets: the colors and the shape of the indicator. */
const LIVERY_STYLE =
  '--foreman-indicator-color: oklch(0.6 0.13 163); --foreman-indicator-radius: 0.375rem; --foreman-indicator-size: 4rem; --foreman-indicator-stroke: 4px; display: flex; align-items: center; gap: 1.5rem'

export class IndicatorLiveryDemo extends Component {
  voice = machine(this, new VoiceMachine())
  amplitude = new FakeAmplitudeSource(0.7)
  listening = this.voice.listen()

  <template>
    <section
      data-test-foreman
      data-state={{this.voice.value}}
      style="display: grid; gap: 0.75rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      <div style={{LIVERY_STYLE}}>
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
      <p>The livery sets the color, the shape and the size of the indicator.</p>
    </section>
  </template>
}

export const story = {
  name: 'Voice/Indicator with a livery',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in Machines/Turn.
    const demo = new VoiceDemoHarness(env)
    await demo.indicator('square').isReducedMotion.should.equal(true)
    await demo.indicator('square').level.should.equal(0.5)
    await demo.indicator('custom').preset.should.equal('custom')
    await demo.indicator('custom').text.should.equal('listening')
  },
}

export const template = <template><IndicatorLiveryDemo /></template>
