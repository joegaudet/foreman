// A unit test of plain logic, as the other unit tests of the guide: QUnit `assert`.
import { module, test } from 'qunit'
import {
  codeChallenge,
  defaultModel,
  liveProvider,
  openRouterKey,
  openRouterSignInUrl,
  sourceName,
} from 'docs-app/demo/live'

/** A fetch that records each request and gives one JSON answer. It uses no network. */
function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; body: string }[] = []
  const fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: String(init?.body) })
    return Promise.resolve(new Response(JSON.stringify(body), { status }))
  }
  return { calls, fetch }
}

module('Unit | demo | live sources', function () {
  test('gives the S256 code challenge of a PKCE verifier', async function (assert) {
    assert.strictEqual(
      await codeChallenge('demo-verifier'),
      'X6mDewR9_DiZGD1GF-f_6qqBTIXN09AXKqj8vY6vNWY',
    )
  })

  test('makes the OpenRouter sign-in URL', async function (assert) {
    const url = new URL(await openRouterSignInUrl('https://example.com/demo', 'demo-verifier'))
    assert.strictEqual(url.origin + url.pathname, 'https://openrouter.ai/auth')
    assert.strictEqual(url.searchParams.get('callback_url'), 'https://example.com/demo')
    assert.strictEqual(
      url.searchParams.get('code_challenge'),
      'X6mDewR9_DiZGD1GF-f_6qqBTIXN09AXKqj8vY6vNWY',
    )
    assert.strictEqual(url.searchParams.get('code_challenge_method'), 'S256')
  })

  test('changes the sign-in code for a key, and sends the key nowhere', async function (assert) {
    const { calls, fetch } = fakeFetch(200, { key: 'sk-or-visitor' })
    assert.strictEqual(await openRouterKey('the-code', 'demo-verifier', fetch), 'sk-or-visitor')
    assert.deepEqual(
      calls.map(call => call.url),
      ['https://openrouter.ai/api/v1/auth/keys'],
    )
    assert.deepEqual(JSON.parse(calls[0]?.body ?? '{}'), {
      code: 'the-code',
      code_verifier: 'demo-verifier',
      code_challenge_method: 'S256',
    })
  })

  test('reports a refused sign-in', async function (assert) {
    const { fetch } = fakeFetch(403, {})
    const result = openRouterKey('bad', 'demo-verifier', fetch).then(
      () => 'no error',
      (error: Error) => error.message,
    )
    assert.strictEqual(await result, 'OpenRouter refused the sign-in (403).')
  })

  test('names each source and its default model', async function (assert) {
    assert.strictEqual(sourceName('openrouter'), 'OpenRouter')
    assert.strictEqual(sourceName('replay'), 'Replay')
    assert.strictEqual(defaultModel('anthropic'), 'claude-sonnet-4-5')
  })

  test('gives a provider for each live source', async function (assert) {
    assert.strictEqual(liveProvider('openrouter', 'k').name, 'openrouter')
    assert.strictEqual(liveProvider('anthropic', 'k').name, 'anthropic')
    assert.strictEqual(liveProvider('openai', 'k').name, 'openai')
  })
})
