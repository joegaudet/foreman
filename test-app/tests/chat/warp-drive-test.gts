// A render test with a real WarpDrive store (ADR 0034, ADR 0142). The store has the Foreman
// schemas and the JSON:API cache. A request handler gives the history as the server would. The
// session reads the resources from the cache of the store, and the thread renders them.
import '@warp-drive/ember/install'
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { useRecommendedStore } from '@warp-drive/core'
import type { Store } from '@warp-drive/core'
import type { Handler, NextFn } from '@warp-drive/core/request'
import type { RequestContext } from '@warp-drive/core/types/request'
import { withDefaults } from '@warp-drive/core/reactive'
import { JSONAPICache } from '@warp-drive/json-api'
import { Thread, foremanSchemas } from '@foreman-ts/ember'
import { ThreadHarness } from '@foreman-ts/test-support'
import { setupSession } from './setup.ts'
import type { Setup } from './setup.ts'

const AT = '2026-12-04T00:00:00.000Z'

const turn = (id: string, author: 'user' | 'agent', by: string, parent: string | null) => ({
  type: 'turn',
  id,
  attributes: {
    state: 'done',
    author,
    authorId: by,
    humanKind: null,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    costUsd: 0,
    createdAt: AT,
  },
  relationships: {
    // A link: in links mode, WarpDrive needs a link or the related resource in `included`.
    parent: {
      data: parent === null ? null : { type: 'turn', id: parent },
      links: { related: `/foreman/turns/${id}/parent` },
    },
  },
})

const message = (id: string, turnId: string, role: 'user' | 'assistant', text: string) => ({
  type: 'message',
  id,
  attributes: { role, parts: [{ type: 'text', text }], createdAt: AT },
  relationships: {
    turn: { data: { type: 'turn', id: turnId }, links: { related: `/foreman/turns/${turnId}` } },
  },
})

/** The JSON:API answers of the server, by path. */
const ANSWERS: Record<string, unknown> = {
  '/foreman/turns': {
    data: [turn('u1', 'user', 'ana', null), turn('a1', 'agent', 'planner', 'u1')],
  },
  '/foreman/messages': {
    data: [
      message('u1-m', 'u1', 'user', 'Name a color.'),
      message('a1-m', 'a1', 'assistant', 'Blue.'),
    ],
  },
}

/** A handler that answers from `ANSWERS`, so the test needs no server. */
const server: Handler = {
  request<T>(context: RequestContext, _next: NextFn<T>): Promise<T> {
    const path = new URL(context.request.url ?? '', 'http://localhost').pathname
    return Promise.resolve(ANSWERS[path] as T)
  },
}

/** Requests a list, and gives the resources of the list from the cache of the store. */
async function fromStore(store: Store, url: string): Promise<unknown[]> {
  const { content } = await store.request<{ identifier: unknown }>({ url, op: 'query' })
  const key = content.identifier as Parameters<Store['cache']['peek']>[0]
  const document = store.cache.peek(key) as { data?: Parameters<Store['cache']['peek']>[0][] }
  return (document.data ?? []).map(resource => store.cache.peek(resource))
}

module('Chat | WarpDrive store', function (hooks) {
  setupRenderingTest(hooks)
  let s: Setup
  hooks.beforeEach(function () {
    s = setupSession()
  })
  hooks.afterEach(function () {
    s.session.stop()
  })

  test('shows a history that a real store with the Foreman schemas gave', async function () {
    const AppStore = useRecommendedStore({
      cache: JSONAPICache,
      schemas: foremanSchemas(withDefaults),
      handlers: [server],
    })
    const store = new AppStore()
    const session = s.session
    await render(<template><Thread @session={{session}} /></template>)
    const thread = new ThreadHarness(ember())
    await thread.empty.should.equal('No messages yet.')
    session.load({ data: await fromStore(store, '/foreman/turns') })
    session.load({ data: await fromStore(store, '/foreman/messages') })
    await settled()
    await thread.authors.should.eql(['Ana', 'Ada the planner'])
    await thread.bodies.should.eql(['Name a color.', 'Blue.'])
  })
})
