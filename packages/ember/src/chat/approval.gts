// <Foreman::Approval>: one human-in-the-loop step (decision 7). An `approval` step has Approve
// and Deny, a `choice` step has one button for each choice, and a `form` step renders a form
// with the Marquetry renderer and the Joinery catalog. The ApprovalMachine holds the state of
// the answer: open, sending, answered or failed.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { fn } from '@ember/helper'
import { Button } from '@ember-joinery/ember'
import { Render } from '@ember-marquetry/ember'
import type { RenderSignature } from '@ember-marquetry/ember'
import { catalog, registry } from '@ember-marquetry/joinery'
import type { JsonValue } from '@foreman-ts/protocol'
import { formAnswers, formSpec } from './spec.ts'
import type { ChatApproval } from './session.ts'

type State = Parameters<NonNullable<RenderSignature['Args']['onStateChange']>>[0]

const is = (a: string, b: string): boolean => a === b

export interface ApprovalSignature {
  Args: {
    approval: ChatApproval
    /** Sends the answer: `approve`, `deny`, the choice, or the values of the form. */
    onAnswer: (approval: ChatApproval, answer: JsonValue) => void
  }
  Element: HTMLElement
}

export default class Approval extends Component<ApprovalSignature> {
  /** The values of the form, as the renderer gives them. */
  @tracked formState: State | null = null

  get spec() {
    return formSpec(this.args.approval.options)
  }

  get state(): State {
    return this.formState ?? this.spec.state
  }

  get isAnswered(): boolean {
    return this.args.approval.state === 'answered'
  }

  /** The buttons accept a click only while the step is open or failed. */
  get isBusy(): boolean {
    return this.args.approval.state === 'sending'
  }

  keepState = (state: State): void => {
    this.formState = state
  }

  answer = (answer: JsonValue): void => {
    this.args.onAnswer(this.args.approval, answer)
  }

  submitForm = (event: Event): void => {
    event.preventDefault()
    this.answer(formAnswers(this.args.approval.options, this.state))
  }

  <template>
    <div
      class='foreman-approval'
      role='group'
      aria-label={{@approval.prompt}}
      data-state={{@approval.state}}
      data-kind={{@approval.kind}}
      data-test-foreman-approval
      ...attributes
    >
      <p class='foreman-approval-prompt' data-test-foreman-approval-prompt>{{@approval.prompt}}</p>
      {{#if this.isAnswered}}
        <p class='foreman-muted' data-test-foreman-approval-answered>Answered.</p>
      {{else}}
        <div class='foreman-approval-actions' data-test-foreman-approval-actions>
          {{#if (is @approval.kind 'approval')}}
            <Button disabled={{this.isBusy}} {{on 'click' (fn this.answer 'approve')}}>
              Approve
            </Button>
            <Button
              @variant='outline'
              disabled={{this.isBusy}}
              {{on 'click' (fn this.answer 'deny')}}
            >Deny</Button>
          {{else if (is @approval.kind 'choice')}}
            {{#each @approval.options as |option|}}
              <Button
                @variant='outline'
                disabled={{this.isBusy}}
                data-test-foreman-approval-choice
                {{on 'click' (fn this.answer option)}}
              >{{option}}</Button>
            {{/each}}
          {{else}}
            <form class='foreman-approval-form' {{on 'submit' this.submitForm}}>
              <Render
                @spec={{this.spec}}
                @catalog={{catalog}}
                @registry={{registry}}
                @state={{this.state}}
                @onStateChange={{this.keepState}}
              />
              <Button type='submit' disabled={{this.isBusy}}>Submit</Button>
            </form>
          {{/if}}
        </div>
        {{#if @approval.error}}
          <p class='foreman-error' role='alert' data-test-foreman-approval-error>
            {{@approval.error}}
          </p>
        {{/if}}
      {{/if}}
    </div>
  </template>
}
