// <Foreman::AgentPicker>: selects the agents of a thread, in order, and the turn mode
// (decision 7). The mode is in the session machine: the picker asks the server for a new mode,
// and the machine changes when the server sends `setMode`. A mode change is possible only while
// the session is idle.
import Component from '@glimmer/component'
import { fn } from '@ember/helper'
import { guidFor } from '@ember/object/internals'
import { Checkbox, Label, NativeSelect } from '@ember-joinery/ember'
import { TURN_MODES } from '@foreman-ts/protocol'
import type { TurnMode } from '@foreman-ts/protocol'
import { MODE_LABELS, agentsFor } from './modes.ts'
import type { ChatSession } from './session.ts'

const isMode = (value: string): value is TurnMode =>
  TURN_MODES.some((mode: TurnMode) => mode === value)

const MODES = TURN_MODES.map((mode: TurnMode) => ({ value: mode, label: MODE_LABELS[mode] }))

export interface AgentPickerSignature {
  Args: {
    session: ChatSession
  }
  Element: HTMLElement
}

export default class AgentPicker extends Component<AgentPickerSignature> {
  id = guidFor(this)
  modes = MODES

  get cannotSetMode(): boolean {
    return this.args.session.state !== 'idle'
  }

  get agents() {
    const { session } = this.args
    return session.agents.map(agent => ({
      ...agent,
      inputId: `${this.id}-${agent.id}`,
      selected: session.selected.includes(agent.id),
    }))
  }

  /** Which agents answer the next message, in order. */
  get order(): string {
    const { session } = this.args
    const name = (id: string) => session.agents.find(agent => agent.id === id)?.name ?? id
    const names = agentsFor(session.mode, session.selected).map(name)
    if (names.length === 0) return 'No agent is selected.'
    if (session.mode === 'moderator') return `Next answer: ${names.join(', ')} (the moderator).`
    return names.length === 1
      ? `Next answer: ${names.join(', ')}.`
      : `Next answers: ${names.join(', ')}.`
  }

  setMode = (value: string): void => {
    if (isMode(value)) void this.args.session.setMode(value)
  }

  /** Adds the agent at the end of the order, or removes it. One agent stays selected. */
  toggle = (id: string, checked: boolean | 'indeterminate'): void => {
    const { session } = this.args
    const others = session.selected.filter(selected => selected !== id)
    if (checked === true) session.selectAgents([...others, id])
    else if (others.length > 0) session.selectAgents(others)
  }

  <template>
    <section
      class='foreman-panel'
      aria-label='Agents'
      data-state={{@session.state}}
      data-test-foreman-agent-picker
      ...attributes
    >
      <h2 class='foreman-panel-title'>Agents</h2>
      <div class='foreman-panel'>
        <Label for='{{this.id}}-mode'>Turn mode</Label>
        <NativeSelect
          id='{{this.id}}-mode'
          disabled={{this.cannotSetMode}}
          @value={{@session.mode}}
          @onValueChange={{this.setMode}}
          as |s|
        >
          {{#each this.modes as |mode|}}
            <s.Option @value={{mode.value}}>{{mode.label}}</s.Option>
          {{/each}}
        </NativeSelect>
      </div>
      <ul class='foreman-plain-list'>
        {{#each this.agents key='id' as |agent|}}
          <li class='foreman-row'>
            <Checkbox
              id={{agent.inputId}}
              @checked={{agent.selected}}
              @onCheckedChange={{fn this.toggle agent.id}}
            />
            <Label for={{agent.inputId}}>
              <span data-test-foreman-agent-name>{{agent.name}}</span>
            </Label>
            {{#if agent.description}}
              <span class='foreman-muted'>{{agent.description}}</span>
            {{/if}}
          </li>
        {{/each}}
      </ul>
      <p class='foreman-muted' data-test-foreman-agent-order>{{this.order}}</p>
    </section>
  </template>
}
