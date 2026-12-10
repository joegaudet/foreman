// The turn bar shows the cost and the tokens of the session (`session.costUsd` and
// `session.usage`), which the server sums from the turns.
import { TurnBar } from '@foreman-ts/ember'
import { TurnBarHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'

const run = (fake: FakeChatConnection) =>
  fake.resource({
    type: 'session',
    id: fake.session,
    attributes: {
      costUsd: 0.0421,
      usage: {
        inputTokens: 18200,
        outputTokens: 2150,
        cacheReadTokens: 12000,
        cacheWriteTokens: 0,
      },
    },
  })

export const story = {
  name: 'Ember/TurnBar/Session cost',
  harness: TurnBarHarness,
  play: async ({ env }: PlayContext<TurnBarHarness>) => {
    const bar = new TurnBarHarness(env)
    await bar.sessionCost.should.equal('Session: $0.04, 18,200 in, 2,150 out')
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    <TurnBar @session={{session}} />
  </ChatDemo>
</template>
