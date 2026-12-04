// The summary of the inspector: the state of the session, the turns, the tokens, the cache
// reads and the cost.
import { InspectorSummary } from '@foreman-ts/inspector'
import { InspectorSummaryHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import InspectorDemo from './inspector-demo.gts'

export const story = {
  name: 'Inspector/InspectorSummary/Session totals',
  harness: InspectorSummaryHarness,
  play: async ({ env }: PlayContext<InspectorSummaryHarness>) => {
    const summary = new InspectorSummaryHarness(env)
    await summary.cells.should.include({ state: 'idle', turns: '3', cost: '$0.0155' })
  },
}

export const template = <template>
  <InspectorDemo @converse={{true}} as |d|>
    <InspectorSummary @session={{d.session}} @trace={{d.trace}} />
  </InspectorDemo>
</template>
