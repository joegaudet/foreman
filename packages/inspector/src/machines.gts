// <InspectorMachines>: the state of each machine of the session: the session machine, the
// outbox and the composer of this client, and the machine of each turn, tool call and human
// step.
import Component from '@glimmer/component'
import { Badge, Table } from '@ember-joinery/ember'
import type { ChatSession } from '@foreman-ts/ember'
import { machineViews } from './views.ts'

export interface InspectorMachinesSignature {
  Args: {
    session: ChatSession
  }
  Element: HTMLElement
}

export default class InspectorMachines extends Component<InspectorMachinesSignature> {
  get rows() {
    return machineViews(this.args.session)
  }

  <template>
    <section
      class='foreman-inspector-section'
      aria-label='Machines'
      data-test-foreman-inspector-machines
      ...attributes
    >
      <Table as |t|>
        <t.Caption>The state of each machine of the session.</t.Caption>
        <t.Header>
          <t.Row>
            <t.Head>Machine</t.Head>
            <t.Head>Id</t.Head>
            <t.Head>State</t.Head>
            <t.Head>Detail</t.Head>
          </t.Row>
        </t.Header>
        <t.Body>
          {{#each this.rows key='key' as |row|}}
            <t.Row data-test-foreman-inspector-row>
              <t.Cell data-test-foreman-inspector-cell data-name='machine'>{{row.machine}}</t.Cell>
              <t.Cell data-test-foreman-inspector-cell data-name='id'>{{row.id}}</t.Cell>
              <t.Cell data-test-foreman-inspector-cell data-name='state'>
                <Badge @variant='outline'>{{row.state}}</Badge>
              </t.Cell>
              <t.Cell data-test-foreman-inspector-cell data-name='detail'>{{row.detail}}</t.Cell>
            </t.Row>
          {{/each}}
        </t.Body>
      </Table>
    </section>
  </template>
}
