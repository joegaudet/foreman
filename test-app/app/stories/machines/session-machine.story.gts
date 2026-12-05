// The session machine of @foreman-ts/machines in Ember: two agents answer in order. Each
// `agentDone` gives the turn to the next agent, and the session goes idle after the last one.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Badge, Button } from '@ember-joinery/ember'
import { machine, send } from '@switchyard-ts/ember'
import { SessionMachine } from '@foreman-ts/machines'
import type { PlayContext } from '@jig-ts/harnessed'
import { SessionDemoHarness } from 'test-app/tests/machines/session-demo-harness'
import Canvas from '../support/canvas.gts'

const AGENTS = ['planner', 'coder']

export class SessionMachineDemo extends Component {
  session = machine(this, new SessionMachine())

  get state(): string {
    return this.session.state.value
  }

  /** The holder is not tracked: the read of the state makes the getter run on each event. */
  get holder(): string {
    void this.session.state
    return this.session.holder ?? 'nobody'
  }

  /** True when the machine has no transition for the event in its state. */
  cannot = (event: string): boolean => !this.session.can[event]

  <template>
    <Canvas data-test-foreman data-state={{this.state}}>
      <p class="story-plain">
        Session state:
        <Badge @variant="secondary">{{this.state}}</Badge>
        Holder:
        <span data-test-holder>{{this.holder}}</span>
      </p>
      <div class="story-row">
        <Button
          class="story-no-transition"
          disabled={{this.cannot "submit"}}
          {{on "click" (send this.session "submit" AGENTS)}}
        >Send to two agents</Button>
        <Button
          class="story-no-transition"
          @variant="outline"
          disabled={{this.cannot "agentDone"}}
          {{on "click" (send this.session "agentDone")}}
        >Agent done</Button>
        <Button
          class="story-no-transition"
          @variant="destructive"
          disabled={{this.cannot "stop"}}
          {{on "click" (send this.session "stop")}}
        >Stop</Button>
      </div>
    </Canvas>
  </template>
}

export const story = {
  name: 'Machines/SessionMachine/Agents in order',
  harness: SessionDemoHarness,
  play: async ({ env }: PlayContext<SessionDemoHarness>) => {
    // shortcut: a second harness on the same env, as in the turn machine story.
    const session = new SessionDemoHarness(env)
    await session.state.should.equal('idle')
    await session.send('Send to two agents')
    await session.state.should.equal('agentTurn')
    await session.holder.should.equal('planner')
    await session.send('Agent done')
    await session.holder.should.equal('coder')
    await session.send('Agent done')
    await session.state.should.equal('idle')
  },
}

export const template = <template><SessionMachineDemo /></template>
