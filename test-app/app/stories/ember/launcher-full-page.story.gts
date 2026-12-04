// <Launcher> as a full page, with the "night-shift" example livery. The panel fills the page.
import { Launcher, Livery } from '@foreman-ts/ember'
import { exampleLiveries } from '@foreman-ts/livery'
import { LauncherHarness } from 'test-app/tests/livery/harnesses'
import type { PlayContext } from '@jig-ts/harnessed'
import Frame from '../support/frame.gts'
import SampleChat from '../support/sample-chat.gts'

const livery = exampleLiveries['full-page']

export const story = {
  name: 'Ember/Launcher/Full page',
  harness: LauncherHarness,
  play: async ({ env }: PlayContext<LauncherHarness>) => {
    const launcher = new LauncherHarness(env)
    await launcher.state.should.equal('embedded')
    await launcher.hasTrigger.should.equal(false)
    await launcher.isPanelVisible.should.equal(true)
    await launcher.title.should.equal('Night Shift console')
  },
}

export const template = <template>
  <Livery @livery={{livery}} as |l|>
    <Frame>
      <Launcher @options={{l.launcher}}>
        <SampleChat @persona={{l.persona}} />
      </Launcher>
    </Frame>
  </Livery>
</template>
