// The inspector of a session with no turn.
import { Inspector } from '@foreman-ts/inspector'
import { InspectorHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import InspectorDemo from './inspector-demo.gts'

export const story = {
  name: 'Inspector/Inspector/Empty session',
  harness: InspectorHarness,
  play: async ({ env }: PlayContext<InspectorHarness>) => {
    const inspector = new InspectorHarness(env)
    await inspector.state.should.equal('turns')
    await inspector.summary.cells.should.include({ turns: '0', cost: '$0.00', holder: 'Nobody' })
    await inspector.turns.empty.should.equal('The session has no turns.')
  },
}

export const template = <template>
  <InspectorDemo as |d|>
    <Inspector @session={{d.session}} @trace={{d.trace}} />
  </InspectorDemo>
</template>
