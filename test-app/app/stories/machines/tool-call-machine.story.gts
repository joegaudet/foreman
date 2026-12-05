// The tool-call machine of @foreman-ts/machines in Ember: a call that needs approval, then runs
// and succeeds. The buttons send its events; a button is off when the machine has no
// transition for its event in the state.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Badge, Button } from '@ember-joinery/ember'
import { machine, send } from '@switchyard-ts/ember'
import { ToolCallMachine } from '@foreman-ts/machines'
import type { PlayContext } from '@jig-ts/harnessed'
import { TurnDemoHarness } from 'test-app/tests/machines/turn-demo-harness'
import Canvas from '../support/canvas.gts'

export class ToolCallMachineDemo extends Component {
  call = machine(this, new ToolCallMachine())

  get state(): string {
    return this.call.state.value
  }

  /** True when the machine has no transition for the event in its state. */
  cannot = (event: string): boolean => !this.call.can[event]

  <template>
    <Canvas data-test-foreman data-state={{this.state}}>
      <p class="story-plain">Tool-call state: <Badge @variant="secondary">{{this.state}}</Badge></p>
      <div class="story-row">
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannot "requestApproval"}}
          {{on "click" (send this.call "requestApproval")}}
        >Ask for approval</Button>
        <Button
          class="story-no-transition"
          disabled={{this.cannot "approve"}}
          {{on "click" (send this.call "approve")}}
        >Approve</Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannot "deny"}}
          {{on "click" (send this.call "deny" "Denied in the story.")}}
        >Deny</Button>
        <Button
          class="story-no-transition"
          disabled={{this.cannot "succeed"}}
          {{on "click" (send this.call "succeed")}}
        >Succeed</Button>
        <Button
          class="story-no-transition"
          @variant="destructive"
          disabled={{this.cannot "cancel"}}
          {{on "click" (send this.call "cancel")}}
        >Stop</Button>
      </div>
    </Canvas>
  </template>
}

export const story = {
  name: 'Machines/ToolCallMachine/Approve and run',
  harness: TurnDemoHarness,
  play: async ({ env }: PlayContext<TurnDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const call = new TurnDemoHarness(env)
    await call.state.should.equal('proposed')
    await call.send('Ask for approval')
    await call.state.should.equal('awaitingApproval')
    await call.send('Approve')
    await call.state.should.equal('running')
    await call.send('Succeed')
    await call.state.should.equal('succeeded')
  },
}

export const template = <template><ToolCallMachineDemo /></template>
