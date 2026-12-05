// An agent turn that is done: markdown, a gen-UI part and the cost.
import { Turn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, personaOf, turnAt } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.agentTurn({
    id: 'a1',
    by: 'planner',
    costUsd: 0.0031,
    text: 'Use the **router**:\n\n```ts\nthis.route("about")\n```',
    parts: [
      {
        type: 'ui',
        spec: {
          root: 'done',
          elements: {
            done: { type: 'Badge', props: { text: 'Plan ready', variant: 'secondary' } },
          },
        },
      },
    ],
  })
}

export const story = {
  name: 'Ember/Turn/Done',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.state.should.equal('done')
    await turn.status.should.equal('Done')
    await turn.markdown.strong.should.eql(['router'])
    await turn.markdown.code.should.eql(['this.route("about")'])
    await turn.uiParts.should.equal(1)
    await turn.cost.should.equal('$0.0031, 0 in, 0 out')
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
