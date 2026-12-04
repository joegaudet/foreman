// A human-in-the-loop step when the server refuses the answer: the error shows, and the user
// can send it again.
import { Approval } from '@foreman-ts/ember'
import { ApprovalHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection, FakeCommand } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, approvalsOf, humanStep } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(humanStep('p1', 'approval', 'Run "deploy" on prod?', null))

/** The fake server refuses the first answer only. */
const respond = (command: FakeCommand, fake: FakeChatConnection) => {
  if (command.type === 'answer' && fake.sent.length === 1)
    throw new Error('The server is not available.')
}

export const story = {
  name: 'Ember/Approval/Failed to send',
  harness: ApprovalHarness,
  play: async ({ env }: PlayContext<ApprovalHarness>) => {
    const step = new ApprovalHarness(env)
    await step.approve()
    await step.state.should.equal('failed')
    await step.error.should.equal('The server is not available.')
    await step.approve()
    await step.state.should.equal('answered')
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} @respond={{respond}} as |session|>
    {{#each (approvalsOf session) as |approval|}}
      <Approval @approval={{approval}} @onAnswer={{answerWith session}} />
    {{/each}}
  </ChatDemo>
</template>
