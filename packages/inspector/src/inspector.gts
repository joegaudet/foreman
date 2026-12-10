// <Inspector>: the inspector panel (decision 25). It shows the turns of a session with their
// tokens, cache reads, cost and latency, one turn with its prompt and tool calls, the state of
// each machine, and the last session events. The inspector machine (ADR 0061) holds the tab
// and the selected turn. The times come from an `InspectorTrace` when the host gives one, else
// from the times that `ChatSession` keeps (ADR 0144). Only the events need a trace.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { Tabs } from '@ember-joinery/ember'
import { machine } from '@switchyard-ts/ember'
import type { ChatSession, ChatTurn } from '@foreman-ts/ember'
import './inspector.css'
import InspectorEvents from './events.gts'
import InspectorMachines from './machines.gts'
import { InspectorMachine } from './machine.ts'
import type { InspectorTab } from './machine.ts'
import InspectorSummary from './summary.gts'
import type { InspectorTrace } from './trace.ts'
import InspectorTurn from './turn.gts'
import InspectorTurns from './turns.gts'

export interface InspectorSignature {
  Args: {
    session: ChatSession
    /** The trace of the session, optional. It gives the events, and the times first. */
    trace?: InspectorTrace
    /** The tab at the start: `turns` (default), `machines` or `events`. */
    tab?: InspectorTab
    /** The heading of the panel. Default `Inspector`. */
    title?: string
  }
  Element: HTMLElement
}

export default class Inspector extends Component<InspectorSignature> {
  inspector: InspectorMachine

  constructor(owner: Owner, args: InspectorSignature['Args']) {
    super(owner, args)
    this.inspector = machine(this, new InspectorMachine())
    if (args.tab !== undefined) this.inspector.show(args.tab)
  }

  get state(): string {
    return this.inspector.state.value
  }

  get tab(): InspectorTab {
    return this.inspector.tab
  }

  get title(): string {
    return this.args.title ?? 'Inspector'
  }

  /** The turn that shows in the `turn` state, or null. */
  get turn(): ChatTurn | null {
    void this.inspector.state
    const id = this.inspector.turnId
    return id === null ? null : (this.args.session.turns.find(turn => turn.id === id) ?? null)
  }

  /** The turn whose button gets the focus after `All turns`. */
  get focusTurn(): string | null {
    void this.inspector.state
    return this.inspector.lastTurnId
  }

  showTab = (tab: string): void => {
    this.inspector.show(tab)
  }

  selectTurn = (id: string): void => {
    if (this.inspector.can['selectTurn']) this.inspector.selectTurn(id)
  }

  back = (): void => {
    if (this.inspector.can['back']) this.inspector.back()
  }

  <template>
    <section
      class='foreman-inspector'
      aria-label={{this.title}}
      data-state={{this.state}}
      data-tab={{this.tab}}
      data-test-foreman-inspector
      ...attributes
    >
      <h2 class='foreman-inspector-heading'>{{this.title}}</h2>
      <InspectorSummary @session={{@session}} @trace={{@trace}} />
      <Tabs @value={{this.tab}} @onValueChange={{this.showTab}} as |t|>
        <t.List aria-label='Views of the inspector'>
          <t.Trigger @value='turns'>Turns</t.Trigger>
          <t.Trigger @value='machines'>Machines</t.Trigger>
          <t.Trigger @value='events'>Events</t.Trigger>
        </t.List>
        <t.Content @value='turns'>
          {{#if this.turn}}
            <InspectorTurn
              @session={{@session}}
              @turn={{this.turn}}
              @trace={{@trace}}
              @onBack={{this.back}}
            />
          {{else}}
            <InspectorTurns
              @session={{@session}}
              @trace={{@trace}}
              @onSelect={{this.selectTurn}}
              @focusTurn={{this.focusTurn}}
            />
          {{/if}}
        </t.Content>
        <t.Content @value='machines'>
          <InspectorMachines @session={{@session}} />
        </t.Content>
        <t.Content @value='events'>
          <InspectorEvents @session={{@session}} @trace={{@trace}} />
        </t.Content>
      </Tabs>
    </section>
  </template>
}
