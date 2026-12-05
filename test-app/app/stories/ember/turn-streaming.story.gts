// An agent turn that streams its text: the deltas come in, and the status is "Writing".
import { Turn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, personaOf, turnAt } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = async (fake: FakeChatConnection) => {
  await fake.agentTurn({ id: 'a1', by: 'coder', state: 'pending' })
  await fake.turn$('a1', 'stream')
  await fake.emit({ type: 'token.delta', turn: 'a1', message: 'a1-m', text: 'I read the ' })
  await fake.emit({ type: 'token.delta', turn: 'a1', message: 'a1-m', text: 'router now.' })
}

export const story = {
  name: 'Ember/Turn/Writing',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.state.should.equal('streaming')
    await turn.status.should.equal('Writing')
    await turn.body.should.equal('I read the router now.')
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
