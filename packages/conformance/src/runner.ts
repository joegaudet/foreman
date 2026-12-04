// The runner: it sends the requests of each case to a server and matches each answer.
import { MEDIA_TYPE, PROTOCOL_VERSION, VERSION_HEADER } from '@foreman-ts/protocol'
import { interpolate, match } from './match'
import type { Captures } from './match'
import type { Auth, CaseStep, ConformanceCase } from './types'

/** The part of `fetch` that the runner uses. Tests give a fake. */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<Response>

/** The tokens of the server under test (README.md). */
export interface Tokens {
  valid: string
  invalid: string
  limited: string
}

export const DEFAULT_TOKENS: Tokens = Object.freeze({
  valid: 'conformance',
  invalid: 'conformance-invalid',
  limited: 'conformance-limited',
})

/** The number of times that the runner sends a poll step, and the pause between two tries. */
export const POLL_TRIES = 100
export const POLL_PAUSE_MS = 50

export interface RunOptions {
  /** The URL of the server, with no path: `http://localhost:4000`. */
  baseUrl: string
  fetch?: FetchLike
  tokens?: Partial<Tokens>
  /** Waits between two tries of a poll step. Tests give a fake. */
  sleep?: (ms: number) => Promise<void>
}

export type CaseResult =
  { id: string; ok: true } | { id: string; ok: false; step: number; path: string; message: string }

export interface SuiteReport {
  results: CaseResult[]
  passed: number
  failed: number
}

function headersFor(auth: Auth, tokens: Tokens, hasBody: boolean, extra: Record<string, string>) {
  const headers: Record<string, string> = {
    accept: MEDIA_TYPE,
    [VERSION_HEADER.toLowerCase()]: String(PROTOCOL_VERSION),
  }
  if (auth !== 'none') headers['authorization'] = `Bearer ${tokens[auth]}`
  if (hasBody) headers['content-type'] = MEDIA_TYPE
  for (const [name, value] of Object.entries(extra)) headers[name.toLowerCase()] = value
  return headers
}

type StepResult = { ok: true; captures: Captures } | { ok: false; path: string; message: string }

/** Sends the request of one step and matches the answer. */
async function runStep(
  step: CaseStep,
  captures: Captures,
  tokens: Tokens,
  options: RunOptions,
): Promise<StepResult> {
  const fetch: FetchLike = options.fetch ?? ((url, init) => globalThis.fetch(url, init))
  const fail = (path: string, message: string): StepResult => ({ ok: false, path, message })
  const { request, expect } = step
  const body =
    request.body === undefined ? undefined : JSON.stringify(interpolate(request.body, captures))
  const headers = headersFor(
    request.auth ?? 'valid',
    tokens,
    body !== undefined,
    interpolate(request.headers ?? {}, captures),
  )
  const url = `${options.baseUrl.replace(/\/$/, '')}${interpolate(request.path, captures)}`
  const response = await fetch(url, {
    method: request.method,
    headers,
    ...(body === undefined ? {} : { body }),
  })
  if (response.status !== expect.status)
    return fail('status', `expected ${expect.status}, got ${response.status}`)
  if (expect.body !== undefined) {
    let json: unknown
    try {
      json = JSON.parse(await response.text()) as unknown
    } catch {
      return fail('body', 'is not JSON')
    }
    const result = match(expect.body, json, captures)
    if (!result.ok) return fail(result.path ? `body.${result.path}` : 'body', result.message)
    captures = result.captures
  }
  for (const [name, expected] of Object.entries(expect.headers ?? {})) {
    const actual = response.headers.get(name)
    const result = match({ [name]: expected }, actual === null ? {} : { [name]: actual }, captures)
    if (!result.ok) return fail(`headers.${result.path}`, result.message)
    captures = result.captures
  }
  return { ok: true, captures }
}

/**
 * Runs the steps of one case, in order. It stops at the first step that fails. It sends a poll
 * step again until it matches, `POLL_TRIES` times at most.
 */
export async function runCase(c: ConformanceCase, options: RunOptions): Promise<CaseResult> {
  const tokens: Tokens = { ...DEFAULT_TOKENS, ...options.tokens }
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)))
  let captures: Captures = {}
  for (const [index, step] of c.steps.entries()) {
    const tries = step.poll === true ? POLL_TRIES : 1
    let result = await runStep(step, captures, tokens, options)
    for (let attempt = 1; !result.ok && attempt < tries; attempt++) {
      await sleep(POLL_PAUSE_MS)
      result = await runStep(step, captures, tokens, options)
    }
    if (!result.ok)
      return { id: c.id, ok: false, step: index, path: result.path, message: result.message }
    captures = result.captures
  }
  return { id: c.id, ok: true }
}

/** Runs each case, one after the other, and counts the results. */
export async function runSuite(
  cases: readonly ConformanceCase[],
  options: RunOptions,
): Promise<SuiteReport> {
  const results: CaseResult[] = []
  for (const c of cases) results.push(await runCase(c, options))
  const passed = results.filter(result => result.ok).length
  return { results, passed, failed: results.length - passed }
}
