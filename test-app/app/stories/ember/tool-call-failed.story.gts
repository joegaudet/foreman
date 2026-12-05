// A tool call that failed: the reason shows.
import { ToolCall } from '@foreman-ts/ember'
import { ToolCallHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { toolCall, toolCallsOf } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(
    toolCall('c1', {
      name: 'deploy',
      arguments: { env: 'prod' },
      state: 'failed',
      error: 'The deploy key is not valid.',
    }),
  )

export const story = {
  name: 'Ember/ToolCall/Failed',
  harness: ToolCallHarness,
  play: async ({ env }: PlayContext<ToolCallHarness>) => {
    const call = new ToolCallHarness(env)
    await call.state.should.equal('failed')
    await call.reason.should.equal('The deploy key is not valid.')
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
