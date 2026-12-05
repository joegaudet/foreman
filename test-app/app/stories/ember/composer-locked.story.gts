// The composer while an agent holds the turn: it locks, and a note says who holds the turn.
import { Composer } from '@foreman-ts/ember'
import { ComposerHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) => fake.session$('submit', ['planner'])

export const story = {
  name: 'Ember/Composer/Locked',
  harness: ComposerHarness,
  play: async ({ env }: PlayContext<ComposerHarness>) => {
    const composer = new ComposerHarness(env)
    await composer.state.should.equal('locked')
    await composer.note.should.contain('holds the turn.')
    await composer.canSend.should.equal(false)
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    <Composer @session={{session}} />
  </ChatDemo>
</template>
