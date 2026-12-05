// The people and the agents in a session, and who holds the turn.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Presence } from '@foreman-ts/ember'
import { PresenceHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'
import Canvas from '../support/canvas.gts'

export class PresenceDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(async () => {
      await fake.emit({
        type: 'presence',
        members: [
          { id: 'ana', kind: 'user', name: 'Ana' },
          { id: 'ben', kind: 'user', name: 'Ben' },
          { id: 'planner', kind: 'agent' },
          { id: 'coder', kind: 'agent' },
        ],
        holder: 'planner',
      })
      await fake.session$('submit', ['planner', 'coder'])
    })
  }

  <template>
    <Canvas>
      <Presence @session={{this.demo.session}} />
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/Presence/Holder',
  harness: PresenceHarness,
  play: async ({ env }: PlayContext<PresenceHarness>) => {
    const presence = new PresenceHarness(env)
    await presence.members.should.eql(['Ana', 'Ben', 'Ada', 'Lin'])
    await presence.holder.should.equal('Ada')
    await transitionsDone()
  },
}

export const template = <template><PresenceDemo /></template>
