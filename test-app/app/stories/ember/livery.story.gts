// <Livery> with the default Foreman livery: the Workbench tokens, the Foreman stone and the
// amber accent. The Joinery components in it take the tokens of the livery.
import { Badge, Button, Card } from '@ember-joinery/ember'
import { Livery } from '@foreman-ts/ember'
import { LiveryHarness } from 'test-app/tests/livery/harnesses'
import type { PlayContext } from '@jig-ts/harnessed'
import SampleChat from '../livery/sample-chat.gts'

export const story = {
  name: 'Ember/Livery',
  harness: LiveryHarness,
  play: async ({ env }: PlayContext<LiveryHarness>) => {
    const livery = new LiveryHarness(env)
    await livery.name.should.equal('foreman')
    await livery.css.should.contain('--background: #f8fafc;')
    await livery.text.should.contain('Tell me what to do')
  },
}

export const template = <template>
  <Livery as |l|>
    <div style="display: grid; gap: 1rem; padding: 1rem">
      <Card as |c|>
        <c.Header>
          <c.Title @as="h2">The {{l.livery.name}} livery</c.Title>
          <c.Description>The Workbench tokens, with the Foreman colors.</c.Description>
        </c.Header>
        <c.Content>
          <SampleChat @persona={{l.persona}} />
        </c.Content>
      </Card>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center">
        <Button>Primary</Button>
        <Button @variant="secondary">Secondary</Button>
        <Button @variant="outline">Outline</Button>
        <Badge>{{l.persona.indicator}}</Badge>
        <Badge @variant="secondary">{{l.launcher.mode}}</Badge>
      </div>
    </div>
  </Livery>
</template>
