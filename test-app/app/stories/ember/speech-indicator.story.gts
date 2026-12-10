// SpeechIndicator: the four presets on one voice machine. The buttons send the events of the
// machine.
import type { PlayContext } from '@jig-ts/harnessed'
import { VoiceDemoHarness } from 'test-app/tests/voice/voice-demo-harness'
import SpeechIndicatorDemo from './speech-indicator-demo.gts'

export const story = {
  name: 'Ember/SpeechIndicator/All presets',
  harness: VoiceDemoHarness,
  play: async ({ env }: PlayContext<VoiceDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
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
