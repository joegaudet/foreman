// Webhook calls (ADR 0008, ADR 0009). The server sends a signed POST to the URL of a webhook
// tool or a hook. The signature is HMAC-SHA256 of the time and the body. An allow list of hosts
// protects against SSRF: the server sends no request to a host that is not on the list, and it
// does not follow a redirect.
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { JsonValue } from '@foreman-ts/protocol'

export class WebhookError extends Error {
  override readonly name = 'WebhookError'
}

/** The header of the signature: `t=<unix seconds>,v1=<hex HMAC-SHA256>`. */
export const SIGNATURE_HEADER = 'foreman-signature'

/** The part of `fetch` that a webhook call uses. Tests give a fake. */
export type WebhookFetch = (
  url: string,
  init: {
    method: 'POST'
    headers: Record<string, string>
    body: string
    redirect: 'manual'
    signal?: AbortSignal
  },
) => Promise<Response>

const hmac = (secret: string, timestamp: number, body: string) =>
  createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')

/** The signature header of `body` at the time `now` (ms). */
export function signWebhook(secret: string, now: number, body: string): string {
  const timestamp = Math.floor(now / 1000)
  return `t=${timestamp},v1=${hmac(secret, timestamp, body)}`
}

/**
 * True when `header` is a signature of `body` with `secret`, made no more than
 * `toleranceSeconds` (default 300) from `now`. A receiver of a webhook uses it.
 */
export function verifyWebhookSignature(
  secret: string,
  header: string,
  body: string,
  options: { now?: number; toleranceSeconds?: number } = {},
): boolean {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header)
  if (match === null) return false
  const timestamp = Number(match[1])
  const now = Math.floor((options.now ?? Date.now()) / 1000)
  if (Math.abs(now - timestamp) > (options.toleranceSeconds ?? 300)) return false
  const expected = Buffer.from(hmac(secret, timestamp, body), 'hex')
  const actual = Buffer.from(match[2] ?? '', 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/**
 * True when `host` is on the allow list. An entry is a host name (`tools.example.com`), or
 * `*.` and a domain (`*.example.com`) for each host under it.
 */
export function isAllowedHost(host: string, allow: readonly string[]): boolean {
  const name = host.toLowerCase()
  return allow.some(entry => {
    const rule = entry.toLowerCase()
    return rule.startsWith('*.') ? name.endsWith(rule.slice(1)) : name === rule
  })
}

export interface WebhookCall {
  url: string
  body: JsonValue
  /** The secret of the HMAC signature. */
  secret: string
  /** The hosts that the server can call (see `isAllowedHost`). */
  allow: readonly string[]
  /** Allows `http:` URLs. Default false: only `https:`. */
  allowHttp?: boolean
  fetch?: WebhookFetch
  /** Default 10000 ms. */
  timeoutMs?: number
  /** The largest answer, in bytes. Default 1 MiB. */
  maxResponseBytes?: number
  /** The time in ms. Default `Date.now`. */
  now?: () => number
}

/** Checks the URL of a call: the scheme, no user info, and the allow list. */
function checkUrl(call: WebhookCall): URL {
  let url: URL
  try {
    url = new URL(call.url)
  } catch {
    throw new WebhookError(`The webhook URL is not valid: ${call.url}`)
  }
  if (url.protocol !== 'https:' && !(call.allowHttp === true && url.protocol === 'http:'))
    throw new WebhookError('A webhook URL must use https.')
  if (url.username !== '' || url.password !== '')
    throw new WebhookError('A webhook URL must not hold a user name or a password.')
  if (!isAllowedHost(url.hostname, call.allow))
    throw new WebhookError(`The host ${url.hostname} is not on the webhook allow list.`)
  return url
}

/** Sends a signed POST with the JSON `body`, and gives the JSON answer. */
export async function callWebhook(call: WebhookCall): Promise<JsonValue> {
  const url = checkUrl(call)
  const body = JSON.stringify(call.body)
  const now = call.now ?? (() => Date.now())
  const fetch: WebhookFetch = call.fetch ?? ((target, init) => globalThis.fetch(target, init))
  let response: Response
  try {
    response = await fetch(url.href, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        [SIGNATURE_HEADER]: signWebhook(call.secret, now(), body),
      },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(call.timeoutMs ?? 10_000),
    })
  } catch (error) {
    throw new WebhookError(
      `The webhook call failed: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
  if (response.status < 200 || response.status > 299)
    throw new WebhookError(`The webhook answered with the status ${response.status}.`)
  const text = await response.text()
  const limit = call.maxResponseBytes ?? 1024 * 1024
  if (Buffer.byteLength(text, 'utf8') > limit)
    throw new WebhookError(`The webhook answer is too large: more than ${limit} bytes.`)
  try {
    const value: JsonValue = JSON.parse(text)
    return value
  } catch {
    throw new WebhookError('The webhook answer is not JSON.')
  }
}

/** The webhook settings of the server: for webhook tools and for hooks. */
export interface WebhookSettings {
  /** The hosts that the server can call (ADR 0009). */
  allow: readonly string[]
  allowHttp?: boolean
  fetch?: WebhookFetch
  /** The credential reference of the HMAC secret, as `vault:webhook-secret`. */
  secretRef: string
  timeoutMs?: number
}

/** The part of the vault that a webhook call uses. */
interface SecretSource {
  resolve(ref: string): Promise<string | null>
}

/** Sends a signed POST with the settings of the server and the secret of the vault. */
export async function callConfiguredWebhook(
  settings: WebhookSettings | undefined,
  vault: SecretSource | undefined,
  url: string,
  body: JsonValue,
): Promise<JsonValue> {
  if (settings === undefined) throw new WebhookError('The server has no webhook settings.')
  const secret = await vault?.resolve(settings.secretRef)
  if (secret === undefined || secret === null)
    throw new WebhookError('The server has no secret for webhook signatures.')
  return callWebhook({
    url,
    body,
    secret,
    allow: settings.allow,
    ...(settings.allowHttp === undefined ? {} : { allowHttp: settings.allowHttp }),
    ...(settings.fetch === undefined ? {} : { fetch: settings.fetch }),
    ...(settings.timeoutMs === undefined ? {} : { timeoutMs: settings.timeoutMs }),
  })
}
