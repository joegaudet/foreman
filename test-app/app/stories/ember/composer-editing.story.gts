// The composer edits an earlier message: the turn bar starts the edit, and the answer makes a
// new branch.
import { Composer, Thread, TurnBar } from '@foreman-ts/ember'
import { ComposerHarness, TurnBarHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.userTurn({ id: 'u1', by: 'ana', text: 'Name a color.' })
  await fake.agentTurn({ id: 'a1', by: 'planner', parent: 'u1', text: 'Red.' })
}

export const story = {
  name: 'Ember/Composer/Editing',
  harness: ComposerHarness,
  play: async ({ env }: PlayContext<ComposerHarness>) => {
    const composer = new ComposerHarness(env)
    await new TurnBarHarness(env).edit()
    await composer.state.should.equal('editing')
    await composer.value.should.equal('Name a color.')
    await composer.note.should.equal('You edit an earlier message. The answer makes a new branch.')
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    <Thread @session={{session}} />
    <TurnBar @session={{session}} />
    <Composer @session={{session}} />
  </ChatDemo>
</template>
