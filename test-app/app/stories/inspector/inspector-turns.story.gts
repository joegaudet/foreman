// The table of the turns: the tokens, the cache reads, the cost and the latency of each turn.
import { InspectorTurns } from '@foreman-ts/inspector'
import { InspectorTurnsHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import InspectorDemo from './inspector-demo.gts'

export const story = {
  name: 'Inspector/InspectorTurns/Turns table',
  harness: InspectorTurnsHarness,
  play: async ({ env }: PlayContext<InspectorTurnsHarness>) => {
    const turns = new InspectorTurnsHarness(env)
    await turns.rows.count.should.equal(3)
    await turns.rows.nth(1).cells.should.include({ author: 'Ada', latency: '1.7 s' })
  },
}

export const template = <template>
  <InspectorDemo @converse={{true}} as |d|>
    <InspectorTurns @session={{d.session}} @trace={{d.trace}} />
  </InspectorDemo>
</template>
