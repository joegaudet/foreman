// The machines of a session: the session machine, the outbox and the composer of this
// client, and each turn and tool call.
import { InspectorMachines } from '@foreman-ts/inspector'
import { InspectorMachinesHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import InspectorDemo from './inspector-demo.gts'

export const story = {
  name: 'Inspector/InspectorMachines/Session machines',
  harness: InspectorMachinesHarness,
  play: async ({ env }: PlayContext<InspectorMachinesHarness>) => {
    const machines = new InspectorMachinesHarness(env)
    await machines.rows.count.should.equal(7)
    await machines.rows.nth(0).cells.should.eql({
      machine: 'session',
      id: 'story',
      state: 'idle',
      detail: 'mode strict, holder none',
    })
  },
}

export const template = <template>
  <InspectorDemo @converse={{true}} as |d|>
    <InspectorMachines @session={{d.session}} />
  </InspectorDemo>
</template>
