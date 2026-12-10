// An agent turn that waits for a person: the approval step shows in the turn.
import { Turn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, personaOf, turnAt } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.agentTurn({ id: 'a1', by: 'planner', state: 'pending', text: 'I can deploy now.' })
  await fake.turn$('a1', 'stream')
  await fake.turn$('a1', 'requestHuman', 'approval')
  await fake.resource({
    type: 'approval',
    id: 'p1',
    attributes: { kind: 'approval', prompt: 'Deploy to prod?', options: null, state: 'pending' },
    relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
  })
}

export const story = {
  name: 'Ember/Turn/Waiting for you',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.state.should.equal('awaitingHuman')
    await turn.status.should.equal('Waiting for you')
    await turn.approvals.prompt.should.equal('Deploy to prod?')
    await turn.approvals.approve()
    await turn.approvals.state.should.equal('answered')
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
