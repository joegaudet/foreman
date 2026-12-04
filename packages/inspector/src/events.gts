// <InspectorEvents>: the last session events of the trace, the newest first, the events that
// the session refused, and the last error of the stream.
import Component from '@glimmer/component'
import { Table } from '@ember-joinery/ember'
import type { ChatSession } from '@foreman-ts/ember'
import { eventSummary, formatClock } from './format.ts'
import type { InspectorTrace } from './trace.ts'

export interface InspectorEventsSignature {
  Args: {
    session: ChatSession
    trace?: InspectorTrace
  }
  Element: HTMLElement
}

export default class InspectorEvents extends Component<InspectorEventsSignature> {
  get rows() {
    const events = this.args.trace?.events ?? []
    return [...events].reverse().map(event => ({
      key: `${event.seq}-${event.at}`,
      seq: String(event.seq),
      time: formatClock(event.at),
      type: event.type,
      summary: eventSummary(event),
    }))
  }

  get note(): string {
    const trace = this.args.trace
    if (trace === undefined) {
      return 'The inspector has no trace. Give it a trace to see the events and the times.'
    }
    if (trace.count === 0) return 'The trace has no events yet.'
    const events = trace.count === 1 ? 'event' : 'events'
    return `The trace read ${trace.count} ${events}. It keeps the last ${trace.limit}.`
  }

  get refused(): string[] {
    return this.args.session.refused.map(problem =>
      problem.path === '' ? problem.message : `${problem.path}: ${problem.message}`,
    )
  }

  get streamError(): string | null {
    const error = this.args.session.streamError
    return error === null ? null : `${error.code}: ${error.message}`
  }

  <template>
    <section
      class='foreman-inspector-section'
      aria-label='Events'
      data-test-foreman-inspector-events
      ...attributes
    >
      <p class='foreman-inspector-muted' data-test-foreman-inspector-events-note>{{this.note}}</p>
      {{#if this.streamError}}
        <p class='foreman-inspector-error' data-test-foreman-inspector-stream-error>
          {{this.streamError}}
        </p>
      {{/if}}
      {{#if this.rows.length}}
        <Table as |t|>
          <t.Caption>The last session events, the newest first.</t.Caption>
          <t.Header>
            <t.Row>
              <t.Head>Seq</t.Head>
              <t.Head>Time (UTC)</t.Head>
              <t.Head>Type</t.Head>
              <t.Head>Summary</t.Head>
            </t.Row>
          </t.Header>
          <t.Body>
            {{#each this.rows key='key' as |row|}}
              <t.Row data-test-foreman-inspector-row>
                <t.Cell data-test-foreman-inspector-cell data-name='seq'>{{row.seq}}</t.Cell>
                <t.Cell data-test-foreman-inspector-cell data-name='time'>{{row.time}}</t.Cell>
                <t.Cell data-test-foreman-inspector-cell data-name='type'>
                  <code>{{row.type}}</code>
                </t.Cell>
                <t.Cell
                  data-test-foreman-inspector-cell
                  data-name='summary'
                >{{row.summary}}</t.Cell>
              </t.Row>
            {{/each}}
          </t.Body>
        </Table>
      {{/if}}
      {{#if this.refused.length}}
        <h3 class='foreman-inspector-subtitle'>Refused events</h3>
        <ul class='foreman-inspector-list'>
          {{#each this.refused as |problem|}}
            <li data-test-foreman-inspector-refused>{{problem}}</li>
          {{/each}}
        </ul>
      {{/if}}
    </section>
  </template>
}
