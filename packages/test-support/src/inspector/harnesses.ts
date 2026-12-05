// The harnesses of the inspector of @foreman-ts/inspector (M10). Each one extends
// ForemanHarness. The inspector shows its values in cells: an element with the test id
// `foreman-inspector-cell` and a `data-name`. `cells()` reads the cells of a harness as a
// record, so a test checks a full row with one `should.eql`.
import { Harness, role, testId } from '@harnessed-ts/core'
import { ForemanHarness } from '../foreman-harness'

/** The helpers that the inspector harnesses share. */
abstract class InspectorPartHarness extends ForemanHarness {
  /** The cells in the host, by name: `{ author: 'Ada', state: 'done' }`. */
  async cells(): Promise<Record<string, string>> {
    const record: Record<string, string> = {}
    for (const cell of await this.elementBy(testId('foreman-inspector-cell')).all()) {
      const name = (await cell.attribute('data-name')) ?? ''
      record[name] = (await cell.text()).trim().replace(/\s+/g, ' ')
    }
    return record
  }

  /** The trimmed text of the element with the test id `id`. */
  protected async textOf(id: string): Promise<string> {
    return (await this.elementBy(testId(id)).text()).trim()
  }

  /** The trimmed texts of all the elements with the test id `id`. None gives []. */
  protected async textsOf(id: string): Promise<string[]> {
    const texts = await this.elementBy(testId(id)).texts()
    return texts.map(text => text.trim())
  }

  /** Clicks the button with this accessible name. */
  protected async press(name: string | RegExp): Promise<void> {
    await this.elementBy(role('button', { name })).click()
  }
}

/** One row of an inspector table: a turn, a tool call, a machine or an event. */
@Harness({ host: testId('foreman-inspector-row') })
export class InspectorRowHarness extends InspectorPartHarness {
  /** Opens the turn of the row (a row of the turns table). */
  async open(): Promise<void> {
    await this.elementBy(role('button')).click()
  }
}

/** The values of the session at the top of the inspector: state, mode, holder and totals. */
@Harness({ host: testId('foreman-inspector-summary') })
export class InspectorSummaryHarness extends InspectorPartHarness {}

/** A list of named values (a `dl`), for example the fields of one turn. */
@Harness({ host: testId('foreman-inspector-fields') })
export class InspectorFieldsHarness extends InspectorPartHarness {}

/** The table of the turns. `state()` is the state of the inspector machine. */
@Harness({ host: testId('foreman-inspector-turns') })
export class InspectorTurnsHarness extends InspectorPartHarness {
  /** The rows of the turns. `turns.rows.nth(1)` is the second turn. */
  get rows(): InspectorRowHarness {
    return this.childHarness(InspectorRowHarness)
  }

  /** The cells of each turn, in order. */
  async list(): Promise<Record<string, string>[]> {
    const rows = await this.rows.all()
    return Promise.all(rows.map(row => row.cells()))
  }

  /** Opens the turn of the row with this index, from 0. */
  async open(index: number): Promise<void> {
    await this.rows.nth(index).open()
  }

  /** The cells of the total row. */
  async totals(): Promise<Record<string, string>> {
    return this.childHarness(InspectorFieldsHarness).cells()
  }

  /** The text that shows when the session has no turn. */
  empty(): Promise<string> {
    return this.textOf('foreman-inspector-empty')
  }
}

/** One turn: its fields, its prompt, its output and its tool calls. */
@Harness({ host: testId('foreman-inspector-turn') })
export class InspectorTurnHarness extends InspectorPartHarness {
  /** The heading: the number and the author of the turn. */
  title(): Promise<string> {
    return this.textOf('foreman-inspector-turn-title')
  }

  /** The fields of the turn: state, tokens, cache, cost and times. */
  fields(): Promise<Record<string, string>> {
    return this.childHarness(InspectorFieldsHarness).cells()
  }

  /** The prompt of the turn as text, or a note when the client has none. */
  prompt(): Promise<string> {
    return this.textOf('foreman-inspector-prompt')
  }

  /** The messages of the prompt, in order: `<author>: <text>`. */
  async promptMessages(): Promise<string[]> {
    const texts = await this.textsOf('foreman-inspector-prompt-message')
    return texts.map(text => text.replace(/\s+/g, ' '))
  }

  /** The text that the agent wrote. */
  output(): Promise<string> {
    return this.textOf('foreman-inspector-output')
  }

  /** The message of the failure of the turn. */
  error(): Promise<string> {
    return this.textOf('foreman-inspector-turn-error')
  }

  /** The rows of the tool calls. */
  get toolCallRows(): InspectorRowHarness {
    return this.childHarness(InspectorRowHarness)
  }

  /** The cells of each tool call, in order. */
  async toolCalls(): Promise<Record<string, string>[]> {
    const rows = await this.toolCallRows.all()
    return Promise.all(rows.map(row => row.cells()))
  }

  /** Goes back to the list of the turns. */
  back(): Promise<void> {
    return this.press('All turns')
  }
}

/** The state of each machine of the session. */
@Harness({ host: testId('foreman-inspector-machines') })
export class InspectorMachinesHarness extends InspectorPartHarness {
  /** The rows of the table. */
  get rows(): InspectorRowHarness {
    return this.childHarness(InspectorRowHarness)
  }

  /** The cells of each machine: `{ machine, id, state, detail }`. */
  async list(): Promise<Record<string, string>[]> {
    const rows = await this.rows.all()
    return Promise.all(rows.map(row => row.cells()))
  }
}

/** The last session events, the newest first, and the events that the session refused. */
@Harness({ host: testId('foreman-inspector-events') })
export class InspectorEventsHarness extends InspectorPartHarness {
  /** The rows of the table. */
  get rows(): InspectorRowHarness {
    return this.childHarness(InspectorRowHarness)
  }

  /** The cells of each event: `{ seq, time, type, summary }`. */
  async list(): Promise<Record<string, string>[]> {
    const rows = await this.rows.all()
    return Promise.all(rows.map(row => row.cells()))
  }

  /** The note above the events: how many the trace read and keeps, or why there are none. */
  note(): Promise<string> {
    return this.textOf('foreman-inspector-events-note')
  }

  /** The problems of the events that `parseEvent` refused. */
  refused(): Promise<string[]> {
    return this.textsOf('foreman-inspector-refused')
  }

  /** The last error of the stream, or an empty text. */
  async streamError(): Promise<string> {
    const count = await this.elementBy(testId('foreman-inspector-stream-error')).count()
    return count === 0 ? '' : this.textOf('foreman-inspector-stream-error')
  }
}

/**
 * `<Inspector>`: the inspector panel. `state()` is the state of the inspector machine
 * (`turns`, `turn`, `machines` or `events`).
 */
@Harness({ host: testId('foreman-inspector') })
export class InspectorHarness extends InspectorPartHarness {
  /** The selected tab: `turns`, `machines` or `events`. */
  tab(): Promise<string | null> {
    return this.self.attribute('data-tab')
  }

  showTurns(): Promise<void> {
    return this.elementBy(role('tab', { name: 'Turns' })).click()
  }

  showMachines(): Promise<void> {
    return this.elementBy(role('tab', { name: 'Machines' })).click()
  }

  showEvents(): Promise<void> {
    return this.elementBy(role('tab', { name: 'Events' })).click()
  }

  get summary(): InspectorSummaryHarness {
    return this.childHarness(InspectorSummaryHarness)
  }

  get turns(): InspectorTurnsHarness {
    return this.childHarness(InspectorTurnsHarness)
  }

  get turn(): InspectorTurnHarness {
    return this.childHarness(InspectorTurnHarness)
  }

  get machines(): InspectorMachinesHarness {
    return this.childHarness(InspectorMachinesHarness)
  }

  get events(): InspectorEventsHarness {
    return this.childHarness(InspectorEventsHarness)
  }
}
