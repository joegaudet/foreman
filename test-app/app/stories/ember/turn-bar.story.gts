// The turn bar with a thread: regenerate made a second answer, so the navigator moves between
// the two branches.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Thread, TurnBar } from '@foreman-ts/ember'
import { ThreadHarness, TurnBarHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'
import Canvas from '../support/canvas.gts'

export class TurnBarDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(async () => {
      await fake.userTurn({ id: 'u1', by: 'ana', text: 'Name a color.' })
      await fake.agentTurn({ id: 'a1', by: 'planner', parent: 'u1', text: 'Red.' })
      await fake.agentTurn({ id: 'a2', by: 'planner', parent: 'u1', text: 'Blue.' })
    })
  }

  <template>
    <Canvas>
      <Thread @session={{this.demo.session}} />
      <TurnBar @session={{this.demo.session}} />
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/TurnBar/Branches',
  harness: TurnBarHarness,
  play: async ({ env }: PlayContext<TurnBarHarness>) => {
    const bar = new TurnBarHarness(env)
    const thread = new ThreadHarness(env)
    await bar.holder.should.equal('Nobody holds the turn.')
    await bar.branch.should.equal('2 of 2')
    await bar.previousBranch()
    await bar.branch.should.equal('1 of 2')
    await thread.bodies.should.eql(['Name a color.', 'Red.'])
    await transitionsDone()
  },
}

export const template = <template><TurnBarDemo /></template>
