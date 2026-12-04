// The content of the launcher stories: a small chat body with the persona of the livery.
// The chat components of M4 go in a launcher the same way.
import { Avatar, Button, Input } from '@ember-joinery/ember'
import type { TOC } from '@ember/component/template-only'
import type { Persona } from '@foreman-ts/livery'

const SampleChat: TOC<{ Args: { persona: Persona } }> = <template>
  <div style="display: grid; gap: var(--foreman-space); padding-block: 0.25rem">
    <div style="display: flex; gap: 0.75rem; align-items: flex-start">
      <Avatar style="box-shadow: 0 0 0 2px var(--foreman-accent)" @name={{@persona.name}} as |a|>
        {{#if @persona.avatar}}
          <a.Image @src={{@persona.avatar}} alt={{@persona.name}} />
        {{/if}}
        <a.Fallback>{{@persona.initials}}</a.Fallback>
      </Avatar>
      <div>
        <p style="margin: 0; font-weight: 600">{{@persona.name}}</p>
        <p style="margin: 0">{{@persona.greeting}}</p>
      </div>
    </div>
    <form style="display: flex; gap: 0.5rem">
      <Input aria-label="Message" />
      <Button type="button">Send</Button>
    </form>
  </div>
</template>

export default SampleChat
