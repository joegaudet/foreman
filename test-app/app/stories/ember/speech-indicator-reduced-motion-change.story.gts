// SpeechIndicator while the user changes `prefers-reduced-motion`: the indicator stops the
// animation and shows the fixed level of the state, then starts it again. A fake media query
// stands in for the setting of the system.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { machine } from '@switchyard-ts/ember'
import { SpeechIndicator } from '@foreman-ts/ember'
import { VoiceMachine } from '@foreman-ts/voice'
import type { PlayContext } from '@jig-ts/harnessed'
import { FakeAmplitudeSource, FakeMediaQuery } from 'test-app/tests/voice/story-fakes'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import Canvas from '../support/canvas.gts'

export class ReducedMotionChangeDemo extends Component {
  voice = machine(this, new VoiceMachine())
  amplitude = new FakeAmplitudeSource(0.9)
  motion = new FakeMediaQuery(false)
  listening = this.voice.listen()

  reduce = (): void => this.motion.set(true)
  allow = (): void => this.motion.set(false)

  <template>
    <Canvas data-test-foreman data-state={{this.voice.value}}>
      <div class="story-row story-row-wide">
        <SpeechIndicator
          @machine={{this.voice}}
          @amplitude={{this.amplitude}}
          @matchMedia={{this.motion.matchMedia}}
        />
      </div>
      <div class="story-row">
        <Button class="story-no-transition" {{on "click" this.reduce}}>Reduce motion</Button>
        <Button class="story-no-transition" @variant="outline" {{on "click" this.allow}}>Allow
          motion</Button>
      </div>
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/SpeechIndicator/Reduced motion change',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const demo = new VoiceDemoHarness(env)
    await demo.indicator().isReducedMotion.should.equal(false)
    await demo.send('Reduce motion')
    await demo.indicator().isReducedMotion.should.equal(true)
    await demo.indicator().level.should.equal(0.5)
    await demo.send('Allow motion')
    await demo.indicator().isReducedMotion.should.equal(false)
  },
}

export const template = <template><ReducedMotionChangeDemo /></template>
