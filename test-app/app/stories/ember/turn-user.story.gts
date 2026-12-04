// A turn of the user: the name of the user and the text of the message.
import { Turn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, personaOf, turnAt } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.userTurn({ id: 'u1', by: 'ana', text: 'How do I add a route to an Ember app?' })
}

export const story = {
  name: 'Ember/Turn/User message',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.authorKind.should.equal('user')
    await turn.author.should.equal('Ana')
    await turn.body.should.equal('How do I add a route to an Ember app?')
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    {{#let (turnAt session 0) as |turn|}}
      {{#if turn}}
        <Turn @turn={{turn}} @persona={{personaOf session turn}} @onAnswer={{answerWith session}} />
      {{/if}}
    {{/let}}
  </ChatDemo>
</template>
