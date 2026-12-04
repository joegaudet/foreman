// <Foreman::Approval>: one human-in-the-loop step (decision 7). An `approval` step has Approve
// and Deny, a `choice` step has one button for each choice, and a `form` step renders a
// Formwright form with the Marquetry renderer (`@ember-marquetry/formwright`, ADR 0147). The
// ApprovalMachine holds the state of the answer: open, sending, answered or failed.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { fn } from '@ember/helper'
import { Button } from '@ember-joinery/ember'
import { defineCatalog, mergeCatalogs } from '@ember-marquetry/core'
import { Render, mergeRegistries } from '@ember-marquetry/ember'
import type { ActionHandler, RenderSignature } from '@ember-marquetry/ember'
import {
  formwrightCatalog,
  formwrightRegistry,
  setupMarquetryForms,
} from '@ember-marquetry/formwright'
import { catalog as joineryCatalog, registry as joineryRegistry } from '@ember-marquetry/joinery'
import type { JsonValue } from '@foreman-ts/protocol'
import { formAnswers, formSpec } from './spec.ts'
import type { ChatApproval } from './session.ts'

type State = Parameters<NonNullable<RenderSignature['Args']['onStateChange']>>[0]

const is = (a: string, b: string): boolean => a === b

// Registers the Joinery controls and field layouts with Formwright. It only sets map entries, so a
// second call (an app that also calls it) does not fail (ADR 0147).
setupMarquetryForms()

/** The action that a valid submit of a form step starts. */
const answerCatalog = defineCatalog({
  components: {},
  actions: { answer: { description: 'Sends the answers of the form step.' } },
})
const catalog = mergeCatalogs(joineryCatalog, formwrightCatalog, answerCatalog)
const registry = mergeRegistries(joineryRegistry, formwrightRegistry)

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

  /** The handlers of the actions of the form. A valid submit starts `answer`. */
  get actions(): Record<string, ActionHandler> {
    return {
      answer: params => {
        if (this.isBusy) return
        this.answer(formAnswers(this.args.approval.options, { answers: params['answers'] }))
      },
    }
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
            <div class='foreman-approval-form'>
              <Render
                @spec={{this.spec}}
                @catalog={{catalog}}
                @registry={{registry}}
                @state={{this.state}}
                @onStateChange={{this.keepState}}
                @actions={{this.actions}}
              />
            </div>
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
