// The three human-in-the-loop steps: approve or deny, a choice, and a form that Marquetry
// renders with the Joinery catalog.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Approval } from '@foreman-ts/ember'
import type { ChatApproval } from '@foreman-ts/ember'
import type { JsonValue } from '@foreman-ts/protocol'
import { ApprovalHarness } from 'test-app/tests/chat/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import { demo, script, transitionsDone } from './chat-fixtures.ts'
import type { Demo } from './chat-fixtures.ts'

const step = (id: string, kind: string, prompt: string, options: string[] | null) => ({
  type: 'approval',
  id,
  attributes: { kind, prompt, options, state: 'pending', answer: null },
  relationships: { turn: { data: { type: 'turn', id: 'a1' } } },
})

export class ApprovalDemo extends Component {
  demo: Demo

  constructor(owner: Owner, args: object) {
    super(owner, args)
    this.demo = demo(this)
    const { fake } = this.demo
    script(async () => {
      await fake.resource(
        step('p1', 'approval', 'Run "deploy" on prod?', null),
        step('p2', 'choice', 'Which region?', ['eu-west', 'us-east']),
        step('p3', 'form', 'Give the release data.', ['Version', 'Notes']),
      )
    })
  }

  get approvals(): readonly ChatApproval[] {
    return this.demo.session.turns[0]?.approvals ?? []
  }

  answer = (approval: ChatApproval, answer: JsonValue) => {
    void this.demo.session.answer(approval, answer)
  }

  <template>
    <div
      style="display: grid; gap: 1rem; padding: 1rem; background: var(--background); color: var(--foreground)"
    >
      {{#each this.approvals as |approval|}}
        <Approval @approval={{approval}} @onAnswer={{this.answer}} />
      {{/each}}
    </div>
  </template>
}

export const story = {
  name: 'Chat/Approval',
  harness: ApprovalHarness,
  play: async ({ env }: PlayContext<ApprovalHarness>) => {
    const steps = new ApprovalHarness(env)
    await steps.nth(0).kind.should.equal('approval')
    await steps.nth(1).choices.should.eql(['eu-west', 'us-east'])
    await steps.nth(2).kind.should.equal('form')
    await steps.nth(0).approve()
    await steps.nth(0).state.should.equal('answered')
    await transitionsDone()
  },
}

export const template = <template><ApprovalDemo /></template>
