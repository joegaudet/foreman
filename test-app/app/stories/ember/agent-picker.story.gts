// The agent picker: the agents of the thread, in order, and the turn mode. The fake server
// accepts each mode change.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { AgentPicker } from '@foreman-ts/ember'
import { AgentPickerHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { TURN_MODES } from '@foreman-ts/protocol'
import { demo, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'
import Canvas from '../support/canvas.gts'

export class AgentPickerDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this, async (command, fake) => {
      if (!('mode' in command) || typeof command.mode !== 'string') return
      const mode = TURN_MODES.find(candidate => candidate === command.mode)
      if (mode !== undefined) await fake.session$('setMode', mode)
    })
  }

  <template>
    <Canvas>
      <AgentPicker @session={{this.demo.session}} />
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/AgentPicker/Modes and order',
  harness: AgentPickerHarness,
  play: async ({ env }: PlayContext<AgentPickerHarness>) => {
    const picker = new AgentPickerHarness(env)
    await picker.mode.should.equal('strict')
    await picker.setMode('round-robin')
    await picker.mode.should.equal('round-robin')
    await picker.toggle('Coder')
    await picker.order.should.equal('Next answers: Planner, Coder.')
    await transitionsDone()
  },
}

export const template = <template><AgentPickerDemo /></template>
