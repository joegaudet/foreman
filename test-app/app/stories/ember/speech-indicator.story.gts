// SpeechIndicator: the four presets on one voice machine. The amplitude is a wave in time, in
// place of a microphone. The buttons send the events of the machine.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { machine, send } from '@switchyard-ts/ember'
import { SpeechIndicator } from '@foreman-ts/ember'
import { VoiceMachine } from '@foreman-ts/voice'
import type { AmplitudeSource } from '@foreman-ts/voice'
import type { PlayContext } from '@jig-ts/harnessed'
import { htmlSafe } from '@ember/template'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'

/** A level that goes up and down in time, as a voice does. */
export const waveAmplitude: AmplitudeSource = {
  level: () => 0.45 + 0.35 * Math.sin(performance.now() / 180),
  bands: count =>
    Array.from({ length: count }, (_, band) =>
      Math.abs(Math.sin(performance.now() / 160 + band * 0.9)),
    ),
  waveform: count =>
    Array.from(
      { length: count },
      (_, i) => Math.sin(i / 2 + performance.now() / 90) * 0.6 * Math.sin((i / count) * Math.PI),
    ),
}

/** The axe audit of the story reads the final colors: the buttons do not fade. */
const NO_TRANSITION = htmlSafe('transition: none')

export class SpeechIndicatorDemo extends Component {
  voice = machine(this, new VoiceMachine())
  amplitude = waveAmplitude

  /** True when the machine has no transition for the event in its state. */
  cannot = (event: string): boolean => !this.voice.can[event]

  <template>
    <section
      data-test-foreman
      data-state={{this.voice.value}}
      style="display: grid; gap: 1rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 1.5rem">
        <SpeechIndicator data-test-orb @machine={{this.voice}} @amplitude={{this.amplitude}} />
        <SpeechIndicator
          data-test-bars
          @machine={{this.voice}}
          @amplitude={{this.amplitude}}
          @preset="bars"
        />
        <SpeechIndicator
          data-test-ring
          @machine={{this.voice}}
          @amplitude={{this.amplitude}}
          @preset="ring"
        />
        <SpeechIndicator
          data-test-waveform
          @machine={{this.voice}}
          @amplitude={{this.amplitude}}
          @preset="waveform"
        />
      </div>
      <p>Voice state: {{this.voice.value}}</p>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem">
        <Button
          style={{NO_TRANSITION}}
          disabled={{this.cannot "listen"}}
          {{on "click" (send this.voice "listen")}}
        >
          Listen
        </Button>
        <Button
          style={{NO_TRANSITION}}
          @variant="outline"
          disabled={{this.cannot "transcribe"}}
          {{on "click" (send this.voice "transcribe")}}
        >Think</Button>
        <Button
          style={{NO_TRANSITION}}
          @variant="outline"
          disabled={{this.cannot "speak"}}
          {{on "click" (send this.voice "speak")}}
        >Speak</Button>
        <Button
          style={{NO_TRANSITION}}
          @variant="outline"
          disabled={{this.cannot "finishSpeaking"}}
          {{on "click" (send this.voice "finishSpeaking")}}
        >Finish</Button>
      </div>
    </section>
  </template>
}

export const story = {
  name: 'Voice/SpeechIndicator',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in Machines/Turn.
    const demo = new VoiceDemoHarness(env)
    await demo.indicator('orb').preset.should.equal('orb')
    await demo.indicator('bars').preset.should.equal('bars')
    await demo.indicator('ring').preset.should.equal('ring')
    await demo.indicator('waveform').preset.should.equal('waveform')
    await demo.indicator('orb').label.should.equal('Voice is off')
    await demo.send('Listen')
    await demo.indicator('ring').state.should.equal('listening')
    await demo.indicator('ring').label.should.equal('Listening')
    await demo.send('Think')
    await demo.send('Speak')
    await demo.indicator('waveform').state.should.equal('speaking')
  },
}

export const template = <template><SpeechIndicatorDemo /></template>
