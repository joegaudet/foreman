// An agent turn that waits for a tool: the persona of the agent (name and accent), the status
// from the turn machine, the message, a running tool call and the cost.
import { Turn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, personaOf, turnAt } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.agentTurn({ id: 'a1', by: 'coder', state: 'pending', costUsd: 0.0125 })
  await fake.turn$('a1', 'stream')
  await fake.emit({
    type: 'token.delta',
    turn: 'a1',
    message: 'a1-m',
    text: 'I run the tests now.',
  })
  await fake.turn$('a1', 'requestTool', 'c1')
  await fake.resource({
    type: 'tool-call',
    id: 'c1',
    attributes: { name: 'run_tests', arguments: { filter: 'chat' }, state: 'running' },
    relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
  })
}

export const story = {
  name: 'Ember/Turn/Running a tool',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.state.should.equal('awaitingTool')
    await turn.status.should.equal('Running tools')
    await turn.author.should.equal('Lin')
    await turn.accent.should.equal('rgb(22, 163, 74)')
    await turn.body.should.equal('I run the tests now.')
    await turn.toolCalls.isRunning.should.equal(true)
    await turn.cost.should.equal('$0.01, 0 in, 0 out')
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
