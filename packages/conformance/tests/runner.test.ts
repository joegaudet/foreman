import { describe, expect, it } from 'vitest'
import { runCase, runSuite } from '../src/index.ts'
import type { ConformanceCase, FetchLike } from '../src/index.ts'

const created: ConformanceCase = {
  id: 'session-create',
  title: 'A new session can be read',
  covers: ['resources'],
  steps: [
    {
      request: {
        method: 'POST',
        path: '/foreman/sessions',
        body: { data: { type: 'session', attributes: { mode: 'strict' } } },
      },
      expect: {
        status: 201,
        headers: { 'content-type': '$prefix:application/vnd.api+json' },
        body: { data: { type: 'session', id: '$capture:session' } },
      },
    },
    {
      request: { method: 'GET', path: '/foreman/sessions/${session}' },
      expect: { status: 200, body: { data: { id: '${session}' } } },
    },
  ],
}

/** A fake server: it records each request and answers from a list. */
function fakeServer(
  answers: { status: number; body?: unknown; headers?: Record<string, string> }[],
) {
  const requests: {
    url: string
    method: string
    headers: Record<string, string>
    body?: string
  }[] = []
  const fetch: FetchLike = async (url, init) => {
    requests.push({ url, method: init.method, headers: init.headers, body: init.body })
    const answer = answers.shift()
    if (!answer) throw new Error('no answer left')
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': 'application/vnd.api+json', ...answer.headers },
    })
  }
  return { fetch, requests }
}

describe('the runner', () => {
  it('sends each request with the token, the version and the media type, and uses captures', async () => {
    const server = fakeServer([
      { status: 201, body: { data: { type: 'session', id: 's1' } } },
      { status: 200, body: { data: { type: 'session', id: 's1' } } },
    ])
    const result = await runCase(created, { baseUrl: 'http://x', fetch: server.fetch })
    expect(result).toEqual({ id: 'session-create', ok: true })
    expect(server.requests[0]).toEqual({
      url: 'http://x/foreman/sessions',
      method: 'POST',
      headers: {
        accept: 'application/vnd.api+json',
        authorization: 'Bearer conformance',
        'content-type': 'application/vnd.api+json',
        'foreman-version': '1',
      },
      body: '{"data":{"type":"session","attributes":{"mode":"strict"}}}',
    })
    expect(server.requests[1]?.url).toBe('http://x/foreman/sessions/s1')
  })

  it('uses the token of `auth`, and sends no token for `none`', async () => {
    const server = fakeServer([{ status: 401 }, { status: 401 }, { status: 429 }])
    const step = (auth: 'none' | 'invalid' | 'limited') => ({
      id: `auth-${auth}`,
      title: 't',
      covers: ['auth' as const],
      steps: [
        {
          request: { method: 'GET' as const, path: '/foreman/tools', auth },
          expect: { status: 401 },
        },
      ],
    })
    await runCase(step('none'), { baseUrl: 'http://x', fetch: server.fetch })
    await runCase(step('invalid'), { baseUrl: 'http://x', fetch: server.fetch })
    await runCase(step('limited'), { baseUrl: 'http://x', fetch: server.fetch })
    expect(server.requests.map(request => request.headers['authorization'])).toEqual([
      undefined,
      'Bearer conformance-invalid',
      'Bearer conformance-limited',
    ])
  })

  it('reports the step, the path and the reason of a failure', async () => {
    const server = fakeServer([{ status: 201, body: { data: { type: 'turn', id: 's1' } } }])
    const result = await runCase(created, { baseUrl: 'http://x', fetch: server.fetch })
    expect(result).toEqual({
      id: 'session-create',
      ok: false,
      step: 0,
      path: 'body.data.type',
      message: 'expected "session", got "turn"',
    })
  })

  it('reports a wrong status and a body that is not JSON', async () => {
    const wrong = fakeServer([{ status: 500 }])
    expect(await runCase(created, { baseUrl: 'http://x', fetch: wrong.fetch })).toMatchObject({
      ok: false,
      path: 'status',
      message: 'expected 201, got 500',
    })
    const text: FetchLike = async () => new Response('oops', { status: 201 })
    expect(await runCase(created, { baseUrl: 'http://x', fetch: text })).toMatchObject({
      ok: false,
      path: 'body',
      message: 'is not JSON',
    })
  })

  it('runs a suite and counts the results', async () => {
    const server = fakeServer([
      { status: 201, body: { data: { type: 'session', id: 's1' } } },
      { status: 200, body: { data: { type: 'session', id: 's1' } } },
      { status: 500 },
    ])
    const report = await runSuite([created, created], { baseUrl: 'http://x', fetch: server.fetch })
    expect(report.passed).toBe(1)
    expect(report.failed).toBe(1)
  })
})
