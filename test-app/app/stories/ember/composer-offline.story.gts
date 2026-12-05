// The composer offline: the messages wait in the queue until the connection opens.
import { Composer } from '@foreman-ts/ember'
import { ComposerHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) => fake.online(false)

export const story = {
  name: 'Ember/Composer/Offline',
  harness: ComposerHarness,
  play: async ({ env }: PlayContext<ComposerHarness>) => {
    const composer = new ComposerHarness(env)
    await composer.state.should.equal('offline')
    await composer.note.should.equal('You are offline. Messages wait until the connection opens.')
    await composer.write('First')
    await composer.write('Second')
    await composer.queued.should.eql(['First', 'Second'])
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    <Composer @session={{session}} />
  </ChatDemo>
</template>
