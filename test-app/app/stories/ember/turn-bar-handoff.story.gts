// The turn bar in the handoff mode: the planner gives the turn to the critic.
import { TurnBar } from '@foreman-ts/ember'
import { TurnBarHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.session$('setMode', 'handoff')
  await fake.session$('submit', ['planner'])
  await fake.session$('handOff', 'critic')
}

export const story = {
  name: 'Ember/TurnBar/Handoff',
  harness: TurnBarHarness,
  play: async ({ env }: PlayContext<TurnBarHarness>) => {
    const bar = new TurnBarHarness(env)
    await bar.state.should.equal('handoff')
    await bar.holder.should.equal('Ada gives the turn to Critic.')
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    <TurnBar @session={{session}} />
  </ChatDemo>
</template>
