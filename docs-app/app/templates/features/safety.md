# Safety

Read this page before you put Foreman in production. Foreman checks each request, each event
and each tool call. Your host code gives the identity and the policy.

## Auth

The Node server takes two hooks:

```ts
const server = createForemanServer({
  // The principal of a bearer token, or null to refuse it: { id, apiKey?, data? }
  authenticate: async token => users.findByToken(token),
  // Decides each request and each Dovetail join and write.
  authorize: async (principal, action, resource) => can(principal, action, resource),
})
```

The actions are `list`, `read`, `create`, `update`, `delete`, `join` and `send`. No token or a
refused token gives 401. A refusal of `authorize` gives 403. Only `GET /foreman/version` needs
no token. The Dovetail `hello` carries the same token.

The Rails engine has a Pundit-style policy class (`index?` … `join?`, `write?`). The FastAPI
package has an `authorize` hook. `@foreman-ts/authz-benchdog` gives the hook from a Benchdog
Authz object; its shape is a guess until Benchdog is on npm (ADR 0074).

## Tool approval

Each tool has a policy: `auto` runs it, `ask` waits for a person, `deny` refuses it. Argument
rules change the policy for some calls. When rules match, the strictest one wins.

```ts
const deleteFile = {
  name: 'delete_file',
  description: 'Deletes a file.',
  inputSchema: { type: 'object', properties: { path: { type: 'string' } } },
  approval: {
    policy: 'ask',
    rules: [
      { argument: 'path', prefix: '/tmp/', policy: 'auto' },
      { argument: 'path', pattern: '^/etc/', policy: 'deny' },
    ],
  },
  run: async ({ path }) => remove(String(path)),
}
```

A rule matches when each of its tests passes: `equals`, `oneOf`, `pattern` or `prefix`.
`decideApproval` gives the decision. With no `approve` function, an `ask` call is denied.

## Budgets

```ts
import { Budget } from '@foreman-ts/core'

new LoopAgent({
  ...config,
  budgets: [
    new Budget({ maxInputTokens: 200_000, maxCostUsd: 2, maxSteps: 20, timeoutMs: 120_000 }),
  ],
})
```

The runner checks each budget before each step, and adds the usage after it. A budget that is
spent stops the turn. The server has no `budget-exceeded` 429 answer yet.

## Rate limits

`RateLimiter` has token buckets for each user, each API key, and the registry writes (stricter).
An empty bucket gives 429 with `Retry-After`.

```ts
import { RateLimiter } from '@foreman-ts/server'

const server = createForemanServer({
  authenticate,
  rateLimits: new RateLimiter({
    perUser: { capacity: 120, refillPerSecond: 2 },
    limitsFor: principal =>
      isPro(principal) ? { perUser: { capacity: 600, refillPerSecond: 10 } } : {},
  }),
})
```

`MemoryRateLimitStore` is for one process. For many processes, give a `RateLimitStore` on
Redis or Postgres. Foreman ships only the memory store. A provider rate limit waits and tries
again with backoff.

## The vault

```ts
import { Vault } from '@foreman-ts/server'

const vault = new Vault({ key: hostKey, env: process.env }) // 32 bytes, or `kms: { wrap, unwrap }`
await vault.put('anthropic', apiKey)
await vault.resolve('vault:anthropic') // the key
```

Each secret has its own data key (AES-256-GCM). The host key or your KMS wraps it. A provider
resource holds a `credentialRef` (`vault:<name>` or `env:<NAME>`), never the secret. The
registry refuses a raw key, and the API never sends a secret.

## The trust boundary

`parseEvent` of `@foreman-ts/protocol` checks each session event that arrives: the type, the
side, each field, and the limits (1 MiB, 32 levels, 256 characters for a name). The system
prompt marks tool results as data, not instructions. Recalled memories are data too.

## Not done

The Rails and FastAPI servers have no vault and no budgets. The Ruby and Python servers have no
agent loop. There is no stop route over HTTP.
