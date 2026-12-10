// The thread of a session with no turn: a note shows.
import { Thread } from '@foreman-ts/ember'
import { ThreadHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import ChatDemo from './chat-demo.gts'

export const story = {
  name: 'Ember/Thread/Empty',
  harness: ThreadHarness,
  play: async ({ env }: PlayContext<ThreadHarness>) => {
    const thread = new ThreadHarness(env)
    await thread.turnCount.should.equal(0)
    await thread.empty.should.equal('No messages yet.')
  },
}

export const template = <template>
  <ChatDemo as |session|>
    <Thread @session={{session}} />
  </ChatDemo>
</template>
