// The multi-agent modes. In the round robin mode, each selected agent answers the message in
// order; the session machine gives the turn to the next agent with `agentDone`. The moderator
// and handoff modes give the turn with `handOff`.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Chat } from '@foreman-ts/ember'
import { ChatHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'

export class ChatModesDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    this.demo.session.selectAgents(['planner', 'coder'])
    const { fake } = this.demo
    script(async () => {
      await fake.session$('setMode', 'round-robin')
      await fake.userTurn({ id: 'u1', by: 'ana', text: 'Add a dark mode to the settings page.' })
      await fake.answer({
        id: 'a1',
        by: 'planner',
        parent: 'u1',
        text: 'Plan: add a theme switch, keep the choice, and apply the `.dark` class.',
      })
      await fake.resource({
        type: 'turn',
        id: 'a2',
        attributes: { state: 'pending', author: 'agent', authorId: 'coder' },
        relationships: { parent: { data: { type: 'turn', id: 'a1' } } },
      })
      await fake.session$('submit', ['coder'])
      await fake.turn$('a2', 'stream')
      await fake.emit({
        type: 'token.delta',
        turn: 'a2',
        message: 'a2-m',
        text: 'I write the switch now.',
      })
    })
  }

  <template>
    <div style="padding: 1rem; background: var(--background); color: var(--foreground)">
      <Chat @session={{this.demo.session}} />
    </div>
  </template>
}

export const story = {
  name: 'Chat/Turn modes',
  harness: ChatHarness,
  play: async ({ env }: PlayContext<ChatHarness>) => {
    const chat = new ChatHarness(env)
    await chat.agentPicker.mode.should.equal('round-robin')
    await chat.agentPicker.order.should.equal('Next answers: Planner, Coder.')
    await chat.thread.authors.should.eql(['Ana', 'Ada', 'Lin'])
    await chat.state.should.equal('agentTurn')
    await chat.turnBar.holder.should.equal('Lin holds the turn.')
    await chat.composer.state.should.equal('locked')
    await transitionsDone()
  },
}

export const template = <template><ChatModesDemo /></template>
