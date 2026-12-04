// The events tab of the inspector: the last session events of the trace, the newest first.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Inspector } from '@foreman-ts/inspector'
import { InspectorHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { converse, inspectorDemo, script } from './inspector-fixtures.ts'
import type { InspectorDemo } from './inspector-fixtures.ts'

export class InspectorEventsDemo extends Component {
  demo: InspectorDemo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = inspectorDemo(this)
    script(() => converse(this.demo))
  }

  <template>
    <div style="padding: 1rem; background: var(--background); color: var(--foreground)">
      <Inspector @session={{this.demo.session}} @trace={{this.demo.trace}} @tab="events" />
    </div>
  </template>
}

export const story = {
  name: 'Inspector/Events',
  harness: InspectorHarness,
  play: async ({ env }: PlayContext<InspectorHarness>) => {
    const inspector = new InspectorHarness(env)
    await inspector.state.should.equal('events')
    await inspector.events.note.should.equal('The trace read 14 events. It keeps the last 200.')
    await inspector.events.rows.nth(0).cells.should.eql({
      seq: '1013',
      time: '09:00:03.770',
      type: 'machine',
      summary: 'session story: agentDone',
    })
  },
}

export const template = <template><InspectorEventsDemo /></template>
