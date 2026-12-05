// A tool call that waits for the approval of a person.
import { ToolCall } from '@foreman-ts/ember'
import { ToolCallHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { toolCall, toolCallsOf } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(
    toolCall('c1', { name: 'deploy', arguments: { env: 'prod' }, state: 'awaitingApproval' }),
  )

export const story = {
  name: 'Ember/ToolCall/Needs approval',
  harness: ToolCallHarness,
  play: async ({ env }: PlayContext<ToolCallHarness>) => {
    const call = new ToolCallHarness(env)
    await call.state.should.equal('awaitingApproval')
    await call.text.should.contain('Needs approval')
    await call.isRunning.should.equal(false)
    await transitionsDone()
  },
}

export const template = <template>
  <ChatDemo @script={{run}} as |session|>
    {{#each (toolCallsOf session) as |c|}}
      <ToolCall @call={{c}} />
    {{/each}}
  </ChatDemo>
</template>
