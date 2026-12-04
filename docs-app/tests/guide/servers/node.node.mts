// The samples of servers/node.md (ADR 0181). The Node server runs only on Node, so ember-tsc
// type-checks this file, and nothing runs it.
import { createForemanServer, listen, loopAgents, Vault } from '@foreman-ts/server'
import { MemorySnapshotStore } from '@foreman-ts/server'
import type { Action, ActionResource, Principal } from '@foreman-ts/server'
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'
import { Budget } from '@foreman-ts/core'
import { HashEmbedder, InMemoryMemoryStore } from '@foreman-ts/memory'

const hostKey = new Uint8Array(32)
const users = { findByToken: async (token: string): Promise<Principal | null> => ({ id: token }) }
const can = (principal: Principal, action: Action, resource: ActionResource): boolean =>
  principal.id !== '' && !(action === 'delete' && resource.type === 'hook')
const memories = new InMemoryMemoryStore({ embedder: new HashEmbedder() })
const snapshots = new MemorySnapshotStore()

const vault = new Vault({ key: hostKey }) // 32 bytes
const server = createForemanServer({
  authenticate: async token => users.findByToken(token), // { id, apiKey? } or null
  authorize: async (principal, action, resource) => can(principal, action, resource),
  vault,
  agents: loopAgents({
    vault,
    createProvider: ({ secret }) => new AnthropicProvider({ apiKey: secret ?? '' }),
    config: () => ({ budgets: [new Budget({ maxSteps: 20 })] }),
  }),
  tools: { add: ({ a, b }) => Number(a) + Number(b) },
  webhooks: { allow: ['tools.example.com'], secretRef: 'vault:webhook-secret' },
  memory: memories, // a MemoryStore of @foreman-ts/memory
  snapshots, // a durable SnapshotStore
})
const { url, close } = await listen(server, { port: 4000 })

export { url, close }
