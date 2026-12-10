// A test fixture: it shows where the focus is inside its block. A focusin event bubbles, so
// the probe sees each focus change of the elements in the block. The tests read the probe
// with a harness (`testId('focus')`).
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'

/** The role (or the tag) and the accessible label of an element. */
function describe(element: Element): string {
  const role = element.getAttribute('role') ?? element.localName
  const label = element.getAttribute('aria-label')
  return label === null ? role : `${role} ${label}`
}

export default class FocusProbe extends Component<{ Blocks: { default: [] } }> {
  @tracked focused = 'nothing'

  noteFocus = (event: FocusEvent) => {
    if (event.target instanceof Element) this.focused = describe(event.target)
  }

  <template>
    <div {{on "focusin" this.noteFocus}}>
      {{yield}}
    </div>
    <output data-test-focus>{{this.focused}}</output>
  </template>
}
