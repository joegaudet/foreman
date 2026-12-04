// A tool call that runs: a progress indicator shows.
import { ToolCall } from '@foreman-ts/ember'
import { ToolCallHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { toolCall, toolCallsOf } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(
    toolCall('c1', { name: 'run_tests', arguments: { filter: 'chat' }, state: 'running' }),
  )

export const story = {
  name: 'Ember/ToolCall/Running',
  harness: ToolCallHarness,
  play: async ({ env }: PlayContext<ToolCallHarness>) => {
    const call = new ToolCallHarness(env)
    await call.state.should.equal('running')
    await call.isRunning.should.equal(true)
    await call.text.should.contain('Running')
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
