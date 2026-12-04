// The content of the launcher stories: a small chat body with the persona of the livery.
// The chat components of M4 go in a launcher the same way.
import { Avatar, Button, Input } from '@ember-joinery/ember'
import type { TOC } from '@ember/component/template-only'
import type { Persona } from '@foreman-ts/livery'
import './story.css'

const SampleChat: TOC<{ Args: { persona: Persona } }> = <template>
  <div class="story-sample-chat">
    <div class="story-sample-chat-person">
      <Avatar class="story-sample-chat-avatar" @name={{@persona.name}} as |a|>
        {{#if @persona.avatar}}
          <a.Image @src={{@persona.avatar}} alt={{@persona.name}} />
        {{/if}}
        <a.Fallback>{{@persona.initials}}</a.Fallback>
      </Avatar>
      <div>
        <p class="story-strong">{{@persona.name}}</p>
        <p class="story-plain">{{@persona.greeting}}</p>
      </div>
    </div>
    <form class="story-row">
      <Input aria-label="Message" />
      <Button type="button">Send</Button>
    </form>
  </div>
</template>

export default SampleChat
