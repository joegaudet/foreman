// The composer offline with a file: the message waits with its attachment, and the file goes
// up when the connection opens (ADR 0186).
import { Composer } from '@foreman-ts/ember'
import { ComposerHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) => fake.online(false)

export const story = {
  name: 'Ember/Composer/Offline with a file',
  harness: ComposerHarness,
  play: async ({ env }: PlayContext<ComposerHarness>) => {
    const composer = new ComposerHarness(env)
    await composer.state.should.equal('offline')
    await composer.attach(new File(['a,b'], 'data.csv', { type: 'text/csv' }))
    await composer.write('See the file.')
    await composer.queued.should.eql(['See the file.'])
    await composer.attachments.should.eql([])
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    <Composer @session={{session}} />
  </ChatDemo>
</template>
