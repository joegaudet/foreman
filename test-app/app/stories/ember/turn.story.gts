// One turn: the persona of the agent (name and accent), the status from the turn machine, the
// message, a running tool call and the cost.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Turn } from '@foreman-ts/ember'
import type { ChatPersona, ChatTurn } from '@foreman-ts/ember'
import { TurnHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'

export class TurnDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(async () => {
      await fake.agentTurn({ id: 'a1', by: 'coder', state: 'pending', costUsd: 0.0125 })
      await fake.turn$('a1', 'stream')
      await fake.emit({
        type: 'token.delta',
        turn: 'a1',
        message: 'a1-m',
        text: 'I run the tests now.',
      })
      await fake.turn$('a1', 'requestTool', 'c1')
      await fake.resource({
        type: 'tool-call',
        id: 'c1',
        attributes: { name: 'run_tests', arguments: { filter: 'chat' }, state: 'running' },
        relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
      })
    })
  }

  get turn(): ChatTurn | undefined {
    return this.demo.session.turns[0]
  }

  get persona(): ChatPersona {
    return this.demo.session.agentPersona('coder')
  }

  <template>
    <div style="padding: 1rem; background: var(--background); color: var(--foreground)">
      {{#if this.turn}}
        <Turn @turn={{this.turn}} @persona={{this.persona}} />
      {{/if}}
    </div>
  </template>
}

export const story = {
  name: 'Chat/Turn',
  harness: TurnHarness,
  play: async ({ env }: PlayContext<TurnHarness>) => {
    const turn = new TurnHarness(env)
    await turn.state.should.equal('awaitingTool')
    await turn.status.should.equal('Running tools')
    await turn.author.should.equal('Lin')
    await turn.accent.should.equal('rgb(22, 163, 74)')
    await turn.body.should.equal('I run the tests now.')
    await turn.toolCalls.isRunning.should.equal(true)
    await turn.cost.should.equal('$0.01, 0 in, 0 out')
    await transitionsDone()
  },
}

export const template = <template><TurnDemo /></template>
