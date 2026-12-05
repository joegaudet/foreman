// <Launcher> as a side panel, with the "greenhouse" example livery. The panel comes in along
// the inline end, at full height.
import { Launcher, Livery } from '@foreman-ts/ember'
import { exampleLiveries } from '@foreman-ts/livery'
import { LauncherHarness } from 'test-app/tests/livery/harnesses'
import type { PlayContext } from '@jig-ts/harnessed'
import Frame from '../support/frame.gts'
import SampleChat from '../support/sample-chat.gts'

const livery = exampleLiveries['side-panel']

export const story = {
  name: 'Ember/Launcher/Side panel',
  harness: LauncherHarness,
  play: async ({ env }: PlayContext<LauncherHarness>) => {
    const launcher = new LauncherHarness(env)
    await launcher.mode.should.equal('side-panel')
    await launcher.state.should.equal('closed')
    await launcher.toggle()
    await launcher.state.should.equal('open')
    await launcher.title.should.equal('Greenhouse help')
    await launcher.pressEscape()
    await launcher.state.should.equal('closed')
    await launcher.toggle()
    await launcher.content.should.contain('Ask me about your plants.')
  },
}

export const template = <template>
  <Livery @livery={{livery}} as |l|>
    <Frame>
      <p class="story-spaced">The page of the host. The help panel opens at the side.</p>
      <Launcher @options={{l.launcher}}>
        <SampleChat @persona={{l.persona}} />
      </Launcher>
    </Frame>
  </Livery>
</template>
