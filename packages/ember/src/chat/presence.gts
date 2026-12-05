// <Foreman::Presence>: the people and the agents in a session (Dovetail presence, ADR 0010),
// and who holds the turn (the session machine).
import Component from '@glimmer/component'
import { Avatar, Badge } from '@ember-joinery/ember'
import type { PresenceMember } from '@foreman-ts/protocol'
import type { ChatSession } from './session.ts'

export interface PresenceSignature {
  Args: {
    session: ChatSession
  }
  Element: HTMLElement
}

interface MemberView {
  id: string
  name: string
  initials: string
  avatar: string | undefined
  isAgent: boolean
  holds: boolean
}

export default class Presence extends Component<PresenceSignature> {
  get members(): MemberView[] {
    const { session } = this.args
    const holder = session.holder
    return session.members.map((member: PresenceMember) => {
      const persona = member.kind === 'agent' ? session.agentPersona(member.id) : null
      const name = member.name ?? session.nameOf(member.id)
      return {
        id: member.id,
        name,
        initials: name.charAt(0).toUpperCase(),
        avatar: persona?.avatar,
        isAgent: member.kind === 'agent',
        holds: member.id === holder,
      }
    })
  }

  get holderName(): string | null {
    const holder = this.args.session.holder
    return holder === null ? null : this.args.session.nameOf(holder)
  }

  <template>
    <section
      class='foreman-panel'
      aria-label='People in the session'
      data-state={{@session.state}}
      data-test-foreman-presence
      ...attributes
    >
      <h2 class='foreman-panel-title'>In the session</h2>
      <ul class='foreman-plain-list'>
        {{#each this.members key='id' as |member|}}
          <li class='foreman-row' data-holds={{member.holds}}>
            <Avatar @size='sm' as |a|>
              {{#if member.avatar}}<a.Image @src={{member.avatar}} alt='' />{{/if}}
              <a.Fallback>{{member.initials}}</a.Fallback>
            </Avatar>
            <span data-test-foreman-member-name>{{member.name}}</span>
            {{#if member.isAgent}}<Badge @variant='outline'>Agent</Badge>{{/if}}
            {{#if member.holds}}<Badge>Holds the turn</Badge>{{/if}}
          </li>
        {{/each}}
      </ul>
      {{#if this.holderName}}
        <p class='foreman-muted'>
          Turn:
          <span data-test-foreman-presence-holder>{{this.holderName}}</span>
        </p>
      {{/if}}
    </section>
  </template>
}
