// A session with a trace for one inspector story. With `@converse`, the scripted conversation
// of inspector-fixtures.ts plays after the first render. The block gets the demo, so a story
// shows only the part that it is about.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import type { ChatSession, ChatTurn } from '@foreman-ts/ember'
import Canvas from '../support/canvas.gts'
import { converse, inspectorDemo, script } from './inspector-fixtures.ts'
import type { InspectorDemo } from './inspector-fixtures.ts'

export interface InspectorDemoSignature {
  Args: { converse?: boolean }
  Blocks: { default: [InspectorDemo] }
  Element: HTMLElement
}

export default class InspectorDemoComponent extends Component<InspectorDemoSignature> {
  demo: InspectorDemo

  constructor(owner: Owner, args: InspectorDemoSignature['Args']) {
    super(owner, args)
    this.demo = inspectorDemo(this)
    if (args.converse) script(() => converse(this.demo))
  }

  <template>
    <Canvas ...attributes>{{yield this.demo}}</Canvas>
  </template>
}

/** The turn at `index` of the visible path, or undefined. */
export const turnAt = (session: ChatSession, index: number): ChatTurn | undefined =>
  session.turns[index]
