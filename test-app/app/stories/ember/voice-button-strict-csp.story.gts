// VoiceButton under a strict Content Security Policy: the layout and the error color come from
// classes, so the button binds no `style` attribute (ADR 0146, ADR 0187).
import Component from '@glimmer/component'
import { VoiceButton } from '@foreman-ts/ember'
import { VoiceSession } from '@foreman-ts/voice'
import { FakeSpeechToText } from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import Canvas from '../support/canvas.gts'

export class VoiceButtonStrictCspDemo extends Component {
  session = new VoiceSession({ stt: new FakeSpeechToText({ error: 'No microphone' }) })

  <template>
    <Canvas data-test-foreman data-state={{this.session.state}}>
      <VoiceButton @session={{this.session}} @mode="toggle" />
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/VoiceButton/Strict CSP',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    const button = new VoiceDemoHarness(env).button()
    await button.press()
    await button.error.should.equal('No microphone')
    await button.styleAttributes.should.eql([])
  },
}

export const template = <template><VoiceButtonStrictCspDemo /></template>
