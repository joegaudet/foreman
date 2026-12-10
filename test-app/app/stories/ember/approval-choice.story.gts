// A human-in-the-loop step of the kind "choice": the user selects one of the options.
import { Approval } from '@foreman-ts/ember'
import { ApprovalHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, approvalsOf, humanStep } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(humanStep('p1', 'choice', 'Which region?', ['eu-west', 'us-east']))

export const story = {
  name: 'Ember/Approval/Choice',
  harness: ApprovalHarness,
  play: async ({ env }: PlayContext<ApprovalHarness>) => {
    const step = new ApprovalHarness(env)
    await step.kind.should.equal('choice')
    await step.choices.should.eql(['eu-west', 'us-east'])
    await step.choose('us-east')
    await step.state.should.equal('answered')
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    {{#each (approvalsOf session) as |approval|}}
      <Approval @approval={{approval}} @onAnswer={{answerWith session}} />
    {{/each}}
  </ChatDemo>
</template>
