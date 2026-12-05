// <Launcher> as a bubble, with the "harbor" example livery. The bubble opens a panel above it.
import { Launcher, Livery } from '@foreman-ts/ember'
import { exampleLiveries } from '@foreman-ts/livery'
import { LauncherHarness } from 'test-app/tests/livery/harnesses'
import type { PlayContext } from '@jig-ts/harnessed'
import Frame from '../support/frame.gts'
import SampleChat from '../support/sample-chat.gts'

const livery = exampleLiveries.bubble

export const story = {
  name: 'Ember/Launcher/Bubble',
  harness: LauncherHarness,
  play: async ({ env }: PlayContext<LauncherHarness>) => {
    const launcher = new LauncherHarness(env)
    await launcher.state.should.equal('closed')
    await launcher.triggerLabel.should.equal('Harbor Desk')
    await launcher.toggle()
    await launcher.state.should.equal('open')
    await launcher.isExpanded.should.equal(true)
    await launcher.title.should.equal('Harbor Desk')
    await launcher.content.should.contain('Welcome aboard.')
  },
}

export const template = <template>
  <Livery @livery={{livery}} as |l|>
    <Frame>
      <p class="story-spaced">The page of the host. Open the chat with the bubble.</p>
      <Launcher @options={{l.launcher}}>
        <SampleChat @persona={{l.persona}} />
      </Launcher>
    </Frame>
  </Livery>
</template>
