// A tool call that is done: its result shows.
import { ToolCall } from '@foreman-ts/ember'
import { ToolCallHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import type { FakeChatConnection } from 'test-app/tests/chat/story-support'
import ChatDemo, { toolCall, toolCallsOf } from './chat-demo.gts'
import { transitionsDone } from './chat-fixtures.ts'

const run = (fake: FakeChatConnection) =>
  fake.resource(
    toolCall('c1', {
      name: 'search_docs',
      arguments: { query: 'ember router' },
      state: 'succeeded',
      result: { hits: 3 },
    }),
  )

export const story = {
  name: 'Ember/ToolCall/Done',
  harness: ToolCallHarness,
  play: async ({ env }: PlayContext<ToolCallHarness>) => {
    const call = new ToolCallHarness(env)
    await call.state.should.equal('succeeded')
    await call.result.should.contain('"hits": 3')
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
