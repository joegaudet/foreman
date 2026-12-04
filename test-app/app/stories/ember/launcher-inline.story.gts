// <Launcher> inline, with the "paper" example livery. The panel fills the box of the host.
import { Launcher, Livery } from '@foreman-ts/ember'
import { exampleLiveries } from '@foreman-ts/livery'
import { LauncherHarness } from 'test-app/tests/livery/harnesses'
import type { PlayContext } from '@jig-ts/harnessed'
import SampleChat from '../support/sample-chat.gts'
import Canvas from '../support/canvas.gts'

const livery = exampleLiveries.inline

export const story = {
  name: 'Ember/Launcher/Inline',
  harness: LauncherHarness,
  play: async ({ env }: PlayContext<LauncherHarness>) => {
    const launcher = new LauncherHarness(env)
    await launcher.state.should.equal('embedded')
    await launcher.mode.should.equal('inline')
    await launcher.hasCloseButton.should.equal(false)
    await launcher.title.should.equal('Ask the editor')
  },
}

export const template = <template>
  <Livery @livery={{livery}} as |l|>
    <Canvas>
      <p class="story-plain">An article of the host. The chat is a part of the page.</p>
      <div class="story-short">
        <Launcher @options={{l.launcher}}>
          <SampleChat @persona={{l.persona}} />
        </Launcher>
      </div>
    </Canvas>
  </Livery>
</template>
