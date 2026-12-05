// One turn of the agent: its prompt, its fields and its tool calls.
import { InspectorTurn } from '@foreman-ts/inspector'
import { InspectorTurnHarness } from 'test-app/tests/inspector/story-support'
import type { PlayContext } from '@jig-ts/harnessed'
import InspectorDemo, { turnAt } from './inspector-demo.gts'

export const story = {
  name: 'Inspector/InspectorTurn/Agent turn',
  harness: InspectorTurnHarness,
  play: async ({ env }: PlayContext<InspectorTurnHarness>) => {
    const turn = new InspectorTurnHarness(env)
    await turn.title.should.equal('Turn #2: Ada')
    await turn.promptMessages.should.eql(['Ana: Add an about page to the app.'])
    await turn.toolCalls.should.eql([
      { id: 'c1', name: 'search_docs', state: 'succeeded', latency: '340 ms' },
    ])
  },
}

export const template = <template>
  <InspectorDemo @converse={{true}} as |d|>
    {{#let (turnAt d.session 1) as |turn|}}
      {{#if turn}}
        <InspectorTurn @session={{d.session}} @turn={{turn}} @trace={{d.trace}} />
      {{/if}}
    {{/let}}
  </InspectorDemo>
</template>
