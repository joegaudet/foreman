// The turn bar while two agents answer in order: it shows who holds the turn and who is next,
// and Stop stops the agents.
import { TurnBar } from '@foreman-ts/ember'
import { TurnBarHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection, FakeCommand } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) => fake.session$('submit', ['planner', 'coder'])

/** The fake server stops the agents when the user asks. */
const respond = async (command: FakeCommand, fake: FakeChatConnection) => {
  if (command.type === 'stop') await fake.session$('stop')
}

export const story = {
  name: 'Ember/TurnBar/Holder and stop',
  harness: TurnBarHarness,
  play: async ({ env }: PlayContext<TurnBarHarness>) => {
    const bar = new TurnBarHarness(env)
    await bar.state.should.equal('agentTurn')
    await bar.holder.should.equal('Ada holds the turn. Next: Lin.')
    await bar.canStop.should.equal(true)
    await bar.stop()
    await bar.state.should.equal('idle')
    await bar.holder.should.equal('Nobody holds the turn.')
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} @respond={{respond}} as |session|>
    <TurnBar @session={{session}} />
  </ChatDemo>
</template>
