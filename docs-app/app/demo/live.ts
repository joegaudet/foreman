// The live sources of the demo (decision 28, ADR 0075). The visitor gives a key, or signs in
// with OpenRouter (OAuth PKCE). The key stays in the memory of the page: the demo sends it only
// to the provider, from the browser, and does not store it.
import type { Provider } from '@foreman-ts/core'
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'
import { OPENAI_COMPATIBLE_BASE_URLS, OpenAIProvider } from '@foreman-ts/provider-openai'

/** Where the answers come from. */
export type DemoSource = 'replay' | 'openrouter' | 'anthropic' | 'openai'

/** The live sources, in the order of the menu. */
export const LIVE_SOURCES: readonly { source: DemoSource; name: string; model: string }[] = [
  { source: 'openrouter', name: 'OpenRouter', model: 'meta-llama/llama-3.3-70b-instruct' },
  { source: 'anthropic', name: 'Anthropic', model: 'claude-sonnet-4-5' },
  { source: 'openai', name: 'OpenAI', model: 'gpt-4.1-mini' },
]

/** The name of a source, for the status line. */
export function sourceName(source: DemoSource): string {
  return LIVE_SOURCES.find(entry => entry.source === source)?.name ?? 'Replay'
}

/** The model that a live source uses when the visitor gives none. */
export function defaultModel(source: DemoSource): string {
  return LIVE_SOURCES.find(entry => entry.source === source)?.model ?? ''
}

type FetchLike = typeof fetch

/** The provider of a live source, with the key of the visitor. */
export function liveProvider(source: DemoSource, apiKey: string, fetch?: FetchLike): Provider {
  switch (source) {
    case 'anthropic':
      return new AnthropicProvider({
        apiKey,
        // The Messages API refuses a call from a browser without this header.
        headers: { 'anthropic-dangerous-direct-browser-access': 'true' },
        ...(fetch && { fetch }),
      })
    case 'openai':
      return new OpenAIProvider({ apiKey, ...(fetch && { fetch }) })
    case 'openrouter':
    case 'replay':
      return new OpenAIProvider({
        name: 'openrouter',
        apiKey,
        baseURL: OPENAI_COMPATIBLE_BASE_URLS.openrouter,
        headers: { 'X-Title': 'Foreman demo' },
        ...(fetch && { fetch }),
      })
  }
}

const OPENROUTER_AUTH = 'https://openrouter.ai/auth'
const OPENROUTER_KEYS = 'https://openrouter.ai/api/v1/auth/keys'

/** The base64url text of some bytes, with no padding. */
function base64Url(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** A new random PKCE code verifier. */
export function newCodeVerifier(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)))
}

/** The S256 code challenge of a PKCE code verifier. */
export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

/** The URL of the OpenRouter sign-in page. OpenRouter sends the visitor back to `callback`. */
export async function openRouterSignInUrl(callback: string, verifier: string): Promise<string> {
  const url = new URL(OPENROUTER_AUTH)
  url.searchParams.set('callback_url', callback)
  url.searchParams.set('code_challenge', await codeChallenge(verifier))
  url.searchParams.set('code_challenge_method', 'S256')
  return url.toString()
}

/** Changes the code of the sign-in for a key of the visitor. */
export async function openRouterKey(
  code: string,
  verifier: string,
  fetch: FetchLike = globalThis.fetch,
): Promise<string> {
  const response = await fetch(OPENROUTER_KEYS, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
  })
  if (!response.ok) throw new Error(`OpenRouter refused the sign-in (${response.status}).`)
  const body = (await response.json()) as { key?: unknown }
  if (typeof body.key !== 'string') throw new Error('OpenRouter gave no key.')
  return body.key
}
