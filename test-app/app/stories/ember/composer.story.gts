// The composer: write a message and send it. Offline, messages wait in the queue. A named
// block gives a place for more actions, for example the voice button.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { on } from '@ember/modifier'
import { Button } from '@ember-joinery/ember'
import { Composer } from '@foreman-ts/ember'
import { ComposerHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'
import Canvas from '../support/canvas.gts'

export class ComposerDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
  }

  goOffline = () => void this.demo.fake.online(false)
  goOnline = () => void this.demo.fake.online(true)

  <template>
    <Canvas>
      <Composer @session={{this.demo.session}}>
        <:actions>
          <Button @variant="outline" @size="sm" type="button">Voice</Button>
        </:actions>
      </Composer>
      <div class="story-row">
        <Button @variant="secondary" @size="sm" {{on "click" this.goOffline}}>Go offline</Button>
        <Button @variant="secondary" @size="sm" {{on "click" this.goOnline}}>Go online</Button>
      </div>
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/Composer/Ready',
  harness: ComposerHarness,
  play: async ({ env }: PlayContext<ComposerHarness>) => {
    const composer = new ComposerHarness(env)
    await composer.state.should.equal('ready')
    await composer.actions.should.equal('Voice')
    await composer.write('Hello')
    await composer.value.should.equal('')
    await transitionsDone()
  },
}

export const template = <template><ComposerDemo /></template>
