// An agent turn that failed: the reason shows, with the cost.
import { Turn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, personaOf, turnAt } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.agentTurn({ id: 'a1', by: 'coder', state: 'pending', costUsd: 0.0042 })
  await fake.turn$('a1', 'fail', 'The budget is exceeded: maxSteps.')
}

export const story = {
  name: 'Ember/Turn/Failed',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.state.should.equal('error')
    await turn.status.should.equal('Failed')
    await turn.error.should.equal('The budget is exceeded: maxSteps.')
    await turn.cost.should.equal('$0.0042, 0 in, 0 out')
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
