// The people and the agents in a session while nobody holds the turn.
import { Presence } from '@foreman-ts/ember'
import { PresenceHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'

const run = (fake: FakeChatConnection) =>
  fake.emit({
    type: 'presence',
    members: [
      { id: 'ana', kind: 'user', name: 'Ana' },
      { id: 'planner', kind: 'agent' },
    ],
    holder: null,
  })

export const story = {
  name: 'Ember/Presence/Nobody holds the turn',
  harness: PresenceHarness,
  play: async ({ env }: PlayContext<PresenceHarness>) => {
    const presence = new PresenceHarness(env)
    await presence.members.should.eql(['Ana', 'Ada'])
    await presence.holder.should.equal('')
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    <Presence @session={{session}} />
  </ChatDemo>
</template>
