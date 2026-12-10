// <Foreman::Thread>: the turns of the visible path of a session (ADR 0003). Edit and
// regenerate make branches; the TurnBar moves between them.
import Component from '@glimmer/component'
import type { RenderCatalog, Registry } from '@ember-marquetry/ember'
import type { JsonValue } from '@foreman-ts/protocol'
import Turn from './turn.gts'
import type { ChatApproval, ChatPersona, ChatSession, ChatTurn } from './session.ts'

export interface ThreadSignature {
  Args: {
    session: ChatSession
    /** The Marquetry catalog of the gen-UI parts. The default is the Joinery catalog. */
    catalog?: RenderCatalog
    /** The Marquetry registry of the gen-UI parts. The default is the Joinery registry. */
    registry?: Registry
  }
  Blocks: {
    /** Shows when the thread has no turn. The default is a short note. */
    empty: []
  }
  Element: HTMLElement
}

export default class Thread extends Component<ThreadSignature> {
  persona = (turn: ChatTurn): ChatPersona => this.args.session.personaOf(turn)

  answer = (approval: ChatApproval, answer: JsonValue): void => {
    void this.args.session.answer(approval, answer)
  }

  <template>
    <section
      class='foreman-thread'
      aria-label='Conversation'
      data-state={{@session.state}}
      data-test-foreman-thread
      ...attributes
    >
      {{#if @session.path.length}}
        <ol class='foreman-thread-turns' aria-live='polite'>
          {{#each @session.path key='id' as |turn|}}
            <li>
              <Turn
                @turn={{turn}}
                @persona={{this.persona turn}}
                @onAnswer={{this.answer}}
                @catalog={{@catalog}}
                @registry={{@registry}}
              />
            </li>
          {{/each}}
        </ol>
      {{else}}
        <p class='foreman-muted foreman-thread-empty' data-test-foreman-thread-empty>
          {{#if (has-block 'empty')}}{{yield to='empty'}}{{else}}No messages yet.{{/if}}
        </p>
      {{/if}}
    </section>
  </template>
}
