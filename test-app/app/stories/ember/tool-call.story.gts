// Tool calls in three states of the tool-call machine: running, done with a cut output, and
// failed.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { ToolCall } from '@foreman-ts/ember'
import type { ChatToolCall } from '@foreman-ts/ember'
import { ToolCallHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'

const call = (id: string, attributes: Record<string, unknown>) => ({
  type: 'tool-call',
  id,
  attributes,
  relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
})

export class ToolCallDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(async () => {
      await fake.resource(
        call('c1', { name: 'run_tests', arguments: { filter: 'chat' }, state: 'running' }),
        call('c2', {
          name: 'read_log',
          arguments: { file: 'server.log' },
          state: 'succeeded',
          result: 'line 1\nline 2\nline 3',
          trimmed: true,
          outputHandle: 'out-7f3a',
        }),
        call('c3', {
          name: 'deploy',
          arguments: { env: 'prod' },
          state: 'failed',
          error: 'The deploy key is not valid.',
        }),
      )
    })
  }

  get calls(): readonly ChatToolCall[] {
    return this.demo.session.turns[0]?.toolCalls ?? []
  }

  <template>
    <div
      style="display: grid; gap: 1rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      {{#each this.calls as |c|}}
        <ToolCall @call={{c}} />
      {{/each}}
    </div>
  </template>
}

export const story = {
  name: 'Chat/ToolCall',
  harness: ToolCallHarness,
  play: async ({ env }: PlayContext<ToolCallHarness>) => {
    const calls = new ToolCallHarness(env)
    await calls.nth(0).state.should.equal('running')
    await calls.nth(0).isRunning.should.equal(true)
    await calls.nth(1).state.should.equal('succeeded')
    await calls.nth(1).outputHandle.should.equal('out-7f3a')
    await calls.nth(2).state.should.equal('failed')
    await calls.nth(2).reason.should.equal('The deploy key is not valid.')
    await transitionsDone()
  },
}

export const template = <template><ToolCallDemo /></template>
