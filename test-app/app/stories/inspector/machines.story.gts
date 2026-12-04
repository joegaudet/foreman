// The machines tab of the inspector: the state of the session machine, of the outbox and the
// composer of this client, and of each turn and tool call.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Inspector } from '@foreman-ts/inspector'
import { InspectorHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { converse, inspectorDemo, script } from './inspector-fixtures.ts'
import type { InspectorDemo } from './inspector-fixtures.ts'

export class InspectorMachinesDemo extends Component {
  demo: InspectorDemo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = inspectorDemo(this)
    script(() => converse(this.demo))
  }

  <template>
    <div style="padding: 1rem; background: var(--background); color: var(--foreground)">
      <Inspector @session={{this.demo.session}} @trace={{this.demo.trace}} @tab="machines" />
    </div>
  </template>
}

export const story = {
  name: 'Inspector/Machines',
  harness: InspectorHarness,
  play: async ({ env }: PlayContext<InspectorHarness>) => {
    const inspector = new InspectorHarness(env)
    await inspector.state.should.equal('machines')
    await inspector.machines.rows.count.should.equal(7)
    await inspector.machines.rows.nth(0).cells.should.eql({
      machine: 'session',
      id: 'story',
      state: 'idle',
      detail: 'mode strict, holder none',
    })
  },
}

export const template = <template><InspectorMachinesDemo /></template>
