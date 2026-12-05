// A human-in-the-loop step of the kind "approval": the user denies the tool call.
import { Approval } from '@foreman-ts/ember'
import { ApprovalHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, approvalsOf, humanStep } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(humanStep('p1', 'approval', 'Drop the table "users"?', null))

export const story = {
  name: 'Ember/Approval/Deny',
  harness: ApprovalHarness,
  play: async ({ env }: PlayContext<ApprovalHarness>) => {
    const step = new ApprovalHarness(env)
    await step.state.should.equal('open')
    await step.deny()
    await step.state.should.equal('answered')
    await step.isOpen.should.equal(false)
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
