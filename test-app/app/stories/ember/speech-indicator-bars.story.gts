// SpeechIndicator with the "bars" preset: off, then listening, then speaking.
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import SpeechIndicatorDemo from './speech-indicator-demo.gts'

export const story = {
  name: 'Ember/SpeechIndicator/Bars',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const demo = new VoiceDemoHarness(env)
    await demo.indicator().preset.should.equal('bars')
    await demo.indicator().label.should.equal('Voice is off')
    await demo.send('Listen')
    await demo.indicator().state.should.equal('listening')
    await demo.indicator().label.should.equal('Listening')
    await demo.send('Think')
    await demo.send('Speak')
    await demo.indicator().state.should.equal('speaking')
    await demo.indicator().label.should.equal('Speaking')
  },
}

export const template = <template><SpeechIndicatorDemo @preset="bars" /></template>
