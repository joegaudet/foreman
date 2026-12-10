// The block form of the chat yields `commandError` and `streamError`, so the host shows them in
// its own layout (ADR 0188).
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Chat } from '@foreman-ts/ember'
import { ChatHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'
import Canvas from '../support/canvas.gts'

export class ChatErrorsDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(async () => {
      await fake.emit({ type: 'error', code: 'rate-limited', message: 'Wait 30 seconds.' })
      await fake.session$('submit', ['planner'])
      fake.refuseNext('The server cannot stop the turn.')
    })
  }

  <template>
    <Canvas>
      <Chat @session={{this.demo.session}} as |c|>
        <c.Thread />
        {{#if c.streamError}}
          <p class="foreman-error" role="alert" data-test-foreman-stream-error>
            {{c.streamError.message}}
          </p>
        {{/if}}
        {{#if c.commandError}}
          <p class="foreman-error" role="alert" data-test-foreman-command-error>
            {{c.commandError}}
          </p>
        {{/if}}
        <c.TurnBar />
      </Chat>
    </Canvas>
  </template>
}

export const story = {
  name: 'Ember/Chat/Errors in a layout',
  harness: ChatHarness,
  play: async ({ env }: PlayContext<ChatHarness>) => {
    const chat = new ChatHarness(env)
    await chat.streamError.should.equal('Wait 30 seconds.')
    await chat.turnBar.stop()
    await chat.commandError.should.equal('The server cannot stop the turn.')
    await transitionsDone()
  },
}

export const template = <template><ChatErrorsDemo /></template>
