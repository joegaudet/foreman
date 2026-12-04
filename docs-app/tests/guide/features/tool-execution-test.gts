// The client sample of features/tool-execution.md (ADR 0181). The Node samples are in
// tool-execution.node.mts.
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import Component from '@glimmer/component'
import { service } from '@ember/service'
import type Owner from '@ember/owner'
import type RouterService from '@ember/routing/router-service'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Chat, ChatSession } from '@foreman-ts/ember'
import { ConnectionHarness, FakeChatConnection } from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'

interface Args {
  connection: FakeChatConnection
}

class RouteChat extends Component<{ Args: Args }> {
  @service declare router: RouterService
  session: ChatSession

  constructor(owner: Owner, args: Args) {
    super(owner, args)
    const id = 's1'
    const user = { id: 'ana', name: 'Ana' }
    const connection = args.connection
    const session = ChatSession.for(this, {
      id,
      user,
      connection,
      tools: { current_route: () => this.router.currentRouteName ?? '' },
    })
    this.session = session
  }

  <template><Chat @session={{this.session}} /></template>
}

module('Guide | tool execution', function (hooks) {
  setupRenderingTest(hooks)

  test('a client tool runs in the browser and sends its result', async function () {
    const fake = new FakeChatConnection({ session: 's1', settle: settled })
    await render(<template><RouteChat @connection={{fake}} /></template>)

    await fake.emit({
      type: 'tool.call',
      toolCall: 'c1',
      turn: 'a1',
      name: 'current_route',
      arguments: {},
    })
    await new ConnectionHarness(ember(), fake).lastCommand.should.eql({
      type: 'tool-result',
      toolCall: 'c1',
      ok: true,
      result: '',
    })
  })
})
