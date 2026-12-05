// VoiceButton when the speech to text fails: the error shows, and the next press tries again.
import Component from '@glimmer/component'
import { VoiceButton } from '@foreman-ts/ember'
import { VoiceSession } from '@foreman-ts/voice'
import { FakeSpeechToText } from 'test-app/tests/voice/story-fakes'
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import Canvas from '../support/canvas.gts'

export class VoiceButtonErrorDemo extends Component {
  session = new VoiceSession({ stt: new FakeSpeechToText({ error: 'No microphone' }) })

  <template>
    <Canvas data-test-foreman data-state={{this.session.state}}>
      <VoiceButton @session={{this.session}} @mode="toggle" />
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/VoiceButton/Error',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const button = new VoiceDemoHarness(env).button()
    await button.error.should.be.null()
    await button.press()
    await button.state.should.equal('error')
    await button.error.should.equal('No microphone')
    await button.label.should.equal('Try again')
  },
}

export const template = <template><VoiceButtonErrorDemo /></template>
