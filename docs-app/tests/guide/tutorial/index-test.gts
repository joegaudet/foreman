// The browser samples of tutorial/index.md (ADR 0181): the chat component of steps 3 and 4, and
// the test of step 5. The module files of step 2 are in index.node.mts and
// index-config.node.mts.
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { setupRenderingTest } from 'ember-qunit'
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Chat, ChatSession, ForemanFeed, Launcher, Livery } from '@foreman-ts/ember'
import type { SyncClientLike } from '@foreman-ts/ember'
import { ChatHarness, FakeChatConnection, LauncherHarness } from '@foreman-ts/test-support'

/** A Dovetail SyncClient that is open and sends nothing. */
const client: SyncClientLike = {
  state: { online: true, connection: 'open' },
  onChange: () => () => undefined,
  subscribe: () => () => undefined,
  write: async () => '1',
}

// app/components/support-chat.gts (the class part)
interface Args {
  sessionId: string
  agentId: string
  client: SyncClientLike // the Dovetail SyncClient of the app
  feed: ForemanFeed // its `feed.sink()` is the StoreSink of that SyncClient
}

export default class SupportChat extends Component<{ Args: Args }> {
  session: ChatSession

  constructor(owner: Owner, args: Args) {
    super(owner, args)
    const connection = args.feed.connection({
      session: args.sessionId,
      user: 'joe',
      client: args.client,
      baseUrl: 'http://localhost:4000',
      getToken: () => 'dev',
    })
    this.session = ChatSession.for(this, {
      id: args.sessionId,
      user: { id: 'joe', name: 'Joe' },
      connection,
      agents: [{ id: args.agentId, name: 'Helper' }],
    })
  }

  <template>
    <Livery as |l|>
      <Launcher @options={{l.launcher}} @mode='side-panel' @header='Helper'>
        <Chat @session={{this.session}} />
      </Launcher>
    </Livery>
  </template>
}

module('Guide | tutorial', function (hooks) {
  setupRenderingTest(hooks)

  test('the support chat shows a launcher in a side panel', async function () {
    const feed = new ForemanFeed()
    await render(
      <template>
        <SupportChat @sessionId='s1' @agentId='helper' @client={{client}} @feed={{feed}} />
      </template>,
    )
    await new LauncherHarness(ember()).mode.should.equal('side-panel')
  })
})

module('Support chat', function (hooks) {
  setupRenderingTest(hooks)

  test('shows the answer of the agent', async function () {
    const fake = new FakeChatConnection({ session: 's1', settle: settled })
    const session = new ChatSession({
      id: 's1',
      user: { id: 'joe', name: 'Joe' },
      connection: fake,
      agents: [{ id: 'helper', name: 'Helper' }],
    }).start()
    await render(<template><Chat @session={{session}} /></template>)

    const chat = new ChatHarness(ember())
    await chat.composer.write('Hello')
    await fake.userTurn({ id: 'u1', by: 'joe', text: 'Hello' })
    await fake.answer({ id: 'a1', by: 'helper', parent: 'u1', text: 'Hi, Joe.' })
    await chat.thread.bodies.should.eql(['Hello', 'Hi, Joe.'])
    session.stop()
  })
})
