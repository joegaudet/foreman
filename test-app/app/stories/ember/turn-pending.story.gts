// An agent turn that did not start to write: the status is "Waiting".
import { Turn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, personaOf, turnAt } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.agentTurn({ id: 'a1', by: 'planner', state: 'pending' })
}

export const story = {
  name: 'Ember/Turn/Waiting',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.state.should.equal('pending')
    await turn.status.should.equal('Waiting')
    await turn.author.should.equal('Ada')
    await turn.accent.should.equal('rgb(37, 99, 235)')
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
