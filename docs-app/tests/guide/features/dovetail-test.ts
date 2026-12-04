// The samples of features/dovetail.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { ChatSession, ForemanFeed } from '@foreman-ts/ember'
import type { FeedOp, FeedSink, SyncClientLike } from '@foreman-ts/ember'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { value } from 'docs-app/tests/helpers/values'

module('Guide | features | dovetail', function (hooks) {
  setupRenderingTest(hooks)

  test('the feed gives the resources of a room to the chat session', async function () {
    // The WarpDrive store sink and the SyncClient of the app, as fakes.
    const kept: FeedOp[] = []
    const store = { kept }
    const storeSink = (target: { kept: FeedOp[] }): FeedSink => ({
      apply: op => target.kept.push(op),
    })
    const rooms: string[] = []
    const syncClient: SyncClientLike = {
      state: { online: true, connection: 'open' },
      onChange: () => () => {},
      subscribe: room => {
        rooms.push(room)
        return () => {}
      },
      write: async () => 'w1',
    }
    const getToken = () => 'token-of-ana'

    const feed = new ForemanFeed()
    const sink = feed.sink(storeSink(store)) // the sink of the SyncClient
    const connection = feed.connection({ session: 's1', user: 'ana', client: syncClient, getToken })

    const user = { id: 'ana', name: 'Ana' }
    const session = new ChatSession({ id: 's1', user, connection }).start()
    sink.apply({
      op: 'upsert',
      document: {
        data: {
          type: 'turn',
          id: 'u1',
          attributes: { state: 'done', author: 'user', authorId: 'ana' },
          relationships: { session: { data: { type: 'session', id: 's1' } } },
        },
      },
    })
    await value(() => rooms).read.should.eql(['session:s1'])
    await value(() => session.turns.length).read.should.equal(1)
    await value(() => kept.length).read.should.equal(1)
  })
})
