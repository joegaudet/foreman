// The last session events of the trace, the newest first.
import { InspectorEvents } from '@foreman-ts/inspector'
import { InspectorEventsHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import InspectorDemo from './inspector-demo.gts'

export const story = {
  name: 'Inspector/InspectorEvents/Last events',
  harness: InspectorEventsHarness,
  play: async ({ env }: PlayContext<InspectorEventsHarness>) => {
    const events = new InspectorEventsHarness(env)
    await events.note.should.equal('The trace read 14 events. It keeps the last 200.')
    await events.rows.nth(0).cells.should.include({ seq: '1013', type: 'machine' })
  },
}

export const template = <template>
  <InspectorDemo @converse={{true}} as |d|>
    <InspectorEvents @session={{d.session}} @trace={{d.trace}} />
  </InspectorDemo>
</template>
