// The inspector next to a thread: the turns of a short conversation with their tokens, cache
// reads, cost and latency. The play function opens the turn of the planner.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Thread } from '@foreman-ts/ember'
import { Inspector } from '@foreman-ts/inspector'
import { InspectorHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { converse, inspectorDemo, script } from './inspector-fixtures.ts'
import type { InspectorDemo } from './inspector-fixtures.ts'

export class InspectorSessionDemo extends Component {
  demo: InspectorDemo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = inspectorDemo(this)
    script(() => converse(this.demo))
  }

  <template>
    <div
      style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 1rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      <Thread @session={{this.demo.session}} />
      <Inspector @session={{this.demo.session}} @trace={{this.demo.trace}} />
    </div>
  </template>
}

export const story = {
  name: 'Inspector/Session',
  harness: InspectorHarness,
  play: async ({ env }: PlayContext<InspectorHarness>) => {
    const inspector = new InspectorHarness(env)
    await inspector.summary.cells.should.include({ turns: '3', cost: '$0.0155' })
    await inspector.turns.rows.count.should.equal(3)
    await inspector.turns.rows.nth(1).cells.should.include({ author: 'Ada', latency: '1.7 s' })
    await inspector.turns.open(1)
    await inspector.turn.title.should.equal('Turn #2: Ada')
    await inspector.turn.prompt.should.equal('Add an about page to the app.')
    await inspector.turn.toolCalls.should.eql([
      { id: 'c1', name: 'search_docs', state: 'succeeded', latency: '340 ms' },
    ])
  },
}

export const template = <template><InspectorSessionDemo /></template>
