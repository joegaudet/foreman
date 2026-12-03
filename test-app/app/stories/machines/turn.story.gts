// The turn machine of @foreman-ts/machines in Ember: @switchyard-ts/ember tracks its state,
// and Joinery buttons send its events. The Foreman components of M4 read their state the same
// way.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Badge, Button } from '@ember-joinery/ember'
import { machine, send } from '@switchyard-ts/ember'
import { TurnMachine } from '@foreman-ts/machines'
import type { PlayContext } from '@jig-ts/harnessed'
import { TurnDemoHarness } from 'test-app/tests/machines/turn-demo-harness'

export class TurnDemo extends Component {
  turn = machine(this, new TurnMachine())

  get state(): string {
    return this.turn.state.value
  }

  /** True when the machine has no transition for the event in its state. */
  cannot = (event: string): boolean => !this.turn.can[event]

  <template>
    <section
      data-test-foreman
      data-state={{this.state}}
      style="display: grid; gap: 0.75rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      <p>Turn state: <Badge @variant="secondary">{{this.state}}</Badge></p>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem">
        <Button disabled={{this.cannot "stream"}} {{on "click" (send this.turn "stream")}}>
          Stream
        </Button>
        <Button
          @variant="outline"
          disabled={{this.cannot "requestTool"}}
          {{on "click" (send this.turn "requestTool" "c1")}}
        >Call a tool</Button>
        <Button
          @variant="outline"
          disabled={{this.cannot "receiveToolResult"}}
          {{on "click" (send this.turn "receiveToolResult" "c1")}}
        >Tool result</Button>
        <Button
          @variant="outline"
          disabled={{this.cannot "requestHuman"}}
          {{on "click" (send this.turn "requestHuman" "approval")}}
        >Ask for approval</Button>
        <Button
          @variant="outline"
          disabled={{this.cannot "answerHuman"}}
          {{on "click" (send this.turn "answerHuman")}}
        >Approve</Button>
        <Button disabled={{this.cannot "finish"}} {{on "click" (send this.turn "finish")}}>
          Finish
        </Button>
        <Button
          @variant="destructive"
          disabled={{this.cannot "cancel"}}
          {{on "click" (send this.turn "cancel")}}
        >Stop</Button>
      </div>
    </section>
  </template>
}

export const story = {
  name: 'Machines/Turn',
  harness: TurnDemoHarness,
  play: async ({ harness, env }: PlayContext<TurnDemoHarness>) => {
    // shortcut: the step wrapper of @jig-ts/harnessed 0.2.0 returns promises with no `should`,
    // so the checks use a second harness on the same env (as in Marquetry); remove it when
    // Jig keeps the `should`.
    const turn = new TurnDemoHarness(env)
    await turn.state.should.equal('pending')
    await harness.send('Stream')
    await turn.state.should.equal('streaming')
    await harness.send('Call a tool')
    await turn.state.should.equal('awaitingTool')
    await harness.send('Ask for approval')
    await turn.state.should.equal('awaitingHuman')
    await harness.send('Approve')
    await turn.state.should.equal('awaitingTool')
    await harness.send('Tool result')
    await turn.state.should.equal('streaming')
    await harness.send('Finish')
    await turn.state.should.equal('done')
  },
}

export const template = <template><TurnDemo /></template>
