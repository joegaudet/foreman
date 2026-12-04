// The skills panel: a pinned skill, a skill that is off, and a skill that a rule trigger
// turned on.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { SkillsPanel } from '@foreman-ts/ember'
import { SkillsPanelHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'
import Canvas from '../support/canvas.gts'

export class SkillsPanelDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
  }

  <template>
    <Canvas>
      <SkillsPanel @session={{this.demo.session}} />
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/SkillsPanel/Pinned and triggered',
  harness: SkillsPanelHarness,
  play: async ({ env }: PlayContext<SkillsPanelHarness>) => {
    const panel = new SkillsPanelHarness(env)
    await panel.pinned.should.eql(['House style'])
    await panel.triggered.should.eql(['Ember expert'])
    await panel.isEnabled('SQL helper').should.equal(false)
    await panel.toggle('SQL helper')
    await panel.isEnabled('SQL helper').should.equal(true)
    await transitionsDone()
  },
}

export const template = <template><SkillsPanelDemo /></template>
