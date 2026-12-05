// An agent turn with a thinking part, collapsed by default, and a tool-result part of a call
// that the turn does not show (ADR 0185).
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
    text: 'Oslo is at 4 °C.',
    parts: [
      { type: 'thinking', text: 'The user wants the weather. I ask the tool.', signature: 's' },
      { type: 'tool-result', toolCall: 'c1', result: { city: 'Oslo', celsius: 4 }, error: null },
    ],
  })
}

export const story = {
  name: 'Ember/Turn/Thinking and tool results',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.thinking.should.eql(['The user wants the weather. I ask the tool.'])
    await turn.thinkingOpen.should.equal(false)
    await turn.toggleThinking()
    await turn.thinkingOpen.should.equal(true)
    await turn.toolResults.should.eql(['{\n  "city": "Oslo",\n  "celsius": 4\n}'])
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
