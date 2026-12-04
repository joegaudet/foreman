// A tool call that is done, with an output that the server cut. The agent can get all of the
// output with the handle.
import { ToolCall } from '@foreman-ts/ember'
import { ToolCallHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { toolCall, toolCallsOf } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(
    toolCall('c1', {
      name: 'read_log',
      arguments: { file: 'server.log' },
      state: 'succeeded',
      result: 'line 1\nline 2\nline 3',
      trimmed: true,
      outputHandle: 'out-7f3a',
    }),
  )

export const story = {
  name: 'Ember/ToolCall/Done with a cut output',
  harness: ToolCallHarness,
  play: async ({ env }: PlayContext<ToolCallHarness>) => {
    const call = new ToolCallHarness(env)
    await call.state.should.equal('succeeded')
    await call.outputHandle.should.equal('out-7f3a')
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
