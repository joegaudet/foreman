// The server samples of features/safety.md (ADR 0181). The Node server runs only on Node, so
// ember-tsc type-checks this file, and nothing runs it.
import { createForemanServer, RateLimiter, Vault } from '@foreman-ts/server'
import type { Action, ActionResource, Principal } from '@foreman-ts/server'

const users = { findByToken: async (token: string): Promise<Principal | null> => ({ id: token }) }
const can = (principal: Principal, action: Action, resource: ActionResource): boolean =>
  principal.id !== '' && !(action === 'delete' && resource.type === 'hook')
const authenticate = async (token: string) => users.findByToken(token)
const isPro = (principal: Principal) => principal.id.startsWith('pro-')
const hostKey = new Uint8Array(32)
const apiKey = 'sk-test'

export const auth = () => {
  const server = createForemanServer({
    // The principal of a bearer token, or null to refuse it: { id, apiKey?, data? }
    authenticate: async token => users.findByToken(token),
    // Decides each request and each Dovetail join and write.
    authorize: async (principal, action, resource) => can(principal, action, resource),
  })
  return server
}

export const limits = () => {
  const server = createForemanServer({
    authenticate,
    rateLimits: new RateLimiter({
      perUser: { capacity: 120, refillPerSecond: 2 },
      limitsFor: principal =>
        isPro(principal) ? { perUser: { capacity: 600, refillPerSecond: 10 } } : {},
    }),
  })
  return server
}

export const secrets = async () => {
  const env = { ANTHROPIC_API_KEY: apiKey }
  const vault = new Vault({ key: hostKey, env }) // 32 bytes, or `kms: { wrap, unwrap }`
  await vault.put('anthropic', apiKey)
  await vault.resolve('vault:anthropic') // the key
  await vault.resolve('env:ANTHROPIC_API_KEY') // ANTHROPIC_API_KEY of env
}
