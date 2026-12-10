// A voice machine with speech indicators and buttons that send the events of the machine. The
// amplitude is a wave in time, in place of a microphone. With `@preset`, the demo shows one
// indicator; with no preset, it shows the four presets on the same machine.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { machine, send } from '@switchyard-ts/ember'
import { SpeechIndicator } from '@foreman-ts/ember'
import type { IndicatorPreset } from '@foreman-ts/ember'
import { VoiceMachine } from '@foreman-ts/voice'
import type { AmplitudeSource } from '@foreman-ts/voice'
import Canvas from '../support/canvas.gts'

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

export interface SpeechIndicatorDemoSignature {
  Args: { preset?: IndicatorPreset }
}

export default class SpeechIndicatorDemo extends Component<SpeechIndicatorDemoSignature> {
  voice = machine(this, new VoiceMachine())
  amplitude = waveAmplitude

  /** True when the machine has no transition for the event in its state. */
  cannot = (event: string): boolean => !this.voice.can[event]

  <template>
    <Canvas data-test-foreman data-state={{this.voice.value}}>
      <div class="story-row story-row-wide">
        {{#if @preset}}
          <SpeechIndicator
            @machine={{this.voice}}
            @amplitude={{this.amplitude}}
            @preset={{@preset}}
          />
        {{else}}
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
        {{/if}}
      </div>
      <p class="story-plain">Voice state: {{this.voice.value}}</p>
      <div class="story-row">
        <Button
          class="story-no-transition"
          disabled={{this.cannot "listen"}}
          {{on "click" (send this.voice "listen")}}
        >
          Listen
        </Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannot "transcribe"}}
          {{on "click" (send this.voice "transcribe")}}
        >Think</Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannot "speak"}}
          {{on "click" (send this.voice "speak")}}
        >Speak</Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannot "finishSpeaking"}}
          {{on "click" (send this.voice "finishSpeaking")}}
        >Finish</Button>
      </div>
    </Canvas>
  </template>
}
