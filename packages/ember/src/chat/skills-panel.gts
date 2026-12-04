// <Foreman::SkillsPanel>: the skills of the session (decision 17). The user turns a skill on or
// off. An admin pinned skill stays on. A badge shows the skills that a rule trigger turned on.
import Component from '@glimmer/component'
import { fn } from '@ember/helper'
import { guidFor } from '@ember/object/internals'
import { Badge, Label, Switch } from '@ember-joinery/ember'
import type { ChatSession } from './session.ts'

export interface SkillsPanelSignature {
  Args: {
    session: ChatSession
  }
  Element: HTMLElement
}

export default class SkillsPanel extends Component<SkillsPanelSignature> {
  id = guidFor(this)

  get skills() {
    return this.args.session.skills.map(skill => ({
      ...skill,
      inputId: `${this.id}-${skill.id}`,
      isTriggered: skill.triggered === true,
    }))
  }

  toggle = (id: string, enabled: boolean): void => {
    void this.args.session.toggleSkill(id, enabled)
  }

  <template>
    <section
      class='foreman-panel'
      aria-label='Skills'
      data-state={{@session.state}}
      data-test-foreman-skills-panel
      ...attributes
    >
      <h2 class='foreman-panel-title'>Skills</h2>
      {{#if this.skills.length}}
        <ul class='foreman-plain-list'>
          {{#each this.skills key='id' as |skill|}}
            <li
              class='foreman-row'
              data-name={{skill.name}}
              data-pinned='{{skill.pinned}}'
              data-triggered='{{skill.isTriggered}}'
              data-test-foreman-skill
            >
              <Switch
                id={{skill.inputId}}
                disabled={{skill.pinned}}
                @checked={{skill.enabled}}
                @onCheckedChange={{fn this.toggle skill.id}}
              />
              <Label for={{skill.inputId}}>
                <span data-test-foreman-skill-name>{{skill.name}}</span>
              </Label>
              {{#if skill.pinned}}<Badge @variant='secondary'>Pinned</Badge>{{/if}}
              {{#if skill.isTriggered}}<Badge @variant='outline'>Triggered</Badge>{{/if}}
            </li>
          {{/each}}
        </ul>
      {{else}}
        <p class='foreman-muted'>This session has no skills.</p>
      {{/if}}
    </section>
  </template>
}
