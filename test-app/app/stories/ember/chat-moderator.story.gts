// The chat in the moderator mode: the first selected agent is the moderator, and only the
// moderator gets the message. The moderator gives the turn to the other agents.
import { Chat } from '@foreman-ts/ember'
import { ChatHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const AGENTS = ['planner', 'coder']

const run = (fake: FakeChatConnection) => fake.session$('setMode', 'moderator')

export const story = {
  name: 'Ember/Chat/Moderator',
  harness: ChatHarness,
  play: async ({ env }: PlayContext<ChatHarness>) => {
    const chat = new ChatHarness(env)
    await chat.agentPicker.mode.should.equal('moderator')
    await chat.agentPicker.order.should.equal('Next answer: Planner (the moderator).')
    await chat.state.should.equal('idle')
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} @agents={{AGENTS}} as |session|>
    <Chat @session={{session}} />
  </ChatDemo>
</template>
