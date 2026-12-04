// The claims of features/generative-ui.md, run as tests. The page has no checked sample.
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Chat, ChatSession } from '@foreman-ts/ember'
import { ChatHarness, FakeChatConnection } from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'

const user = { id: 'ana', name: 'Ana' }
const agents = [{ id: 'planner', name: 'Planner' }]

module('Guide | features | generative UI', function (hooks) {
  setupRenderingTest(hooks)

  test('the thread renders a ui part with the Joinery catalog', async function () {
    const fake = new FakeChatConnection({ session: 's1', settle: settled })
    const session = new ChatSession({ id: 's1', user, connection: fake, agents }).start()
    await render(<template><Chat @session={{session}} /></template>)

    await fake.agentTurn({
      id: 'a1',
      by: 'planner',
      text: 'Done.',
      parts: [
        { type: 'thinking', text: 'The plan needs a badge.' },
        {
          type: 'ui',
          spec: {
            root: 'done',
            elements: {
              done: { type: 'Badge', props: { text: 'Plan ready', variant: 'secondary' } },
            },
          },
        },
      ],
    })
    const turn = new ChatHarness(ember()).thread.turns.nth(0)
    await turn.uiParts.should.equal(1)
    await turn.body.should.include('Plan ready')
    await turn.thinking.should.eql(['The plan needs a badge.'])
    await turn.thinkingOpen.should.equal(false)
  })
})
