// The full chat: a conversation with markdown, a tool call and a gen-UI part, the people in the
// session, the agents and the skills. Send a message: the fake server answers.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Chat } from '@foreman-ts/ember'
import { ChatHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { converse, demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'

let replies = 0

export class ChatDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this, async (command, fake) => {
      if (command.type !== 'message') return
      replies += 1
      const user = `story-u${replies}`
      await fake.userTurn({ id: user, by: 'ana', parent: 'a1', text: 'Thanks. And a link?' })
      await fake.answer({
        id: `story-a${replies}`,
        by: 'planner',
        parent: user,
        text: 'Use `<LinkTo @route="about">`.',
      })
    })
    const { fake } = this.demo
    script(() => converse(fake))
  }

  <template>
    <div style="padding: 1rem; background: var(--background); color: var(--foreground)">
      <Chat @session={{this.demo.session}} />
    </div>
  </template>
}

export const story = {
  name: 'Chat/Chat',
  harness: ChatHarness,
  play: async ({ env }: PlayContext<ChatHarness>) => {
    // shortcut: the step wrapper of @jig-ts/harnessed 0.2.0 returns promises with no `should`,
    // so the checks use a second harness on the same env (as in Marquetry).
    const chat = new ChatHarness(env)
    await chat.state.should.equal('idle')
    await chat.thread.turnCount.should.equal(2)
    await chat.thread.authors.should.eql(['Ana', 'Ada'])
    await chat.thread.turns.nth(1).toolCalls.state.should.equal('succeeded')
    await chat.thread.turns.nth(1).uiParts.should.equal(1)
    await chat.presence.members.should.eql(['Ana', 'Ben', 'Ada'])
    await chat.composer.type('Thanks. And a link?')
    await chat.composer.canSend.should.equal(true)
    await transitionsDone()
  },
}

export const template = <template><ChatDemo /></template>
