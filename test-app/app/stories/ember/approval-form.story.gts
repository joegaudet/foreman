// A human-in-the-loop step of the kind "form": Marquetry renders a Formwright form with the
// Joinery catalog, and the user fills it and sends it.
import { Approval } from '@foreman-ts/ember'
import { ApprovalHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { answerWith, approvalsOf, humanStep } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(humanStep('p1', 'form', 'Give the release data.', ['Version', 'Notes']))

export const story = {
  name: 'Ember/Approval/Form',
  harness: ApprovalHarness,
  play: async ({ env }: PlayContext<ApprovalHarness>) => {
    const step = new ApprovalHarness(env)
    await step.kind.should.equal('form')
    await step.fill('Version', '1.2.0')
    await step.fill('Notes', 'Fixes the login.')
    await step.submit()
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
