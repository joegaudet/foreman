// The Node samples of features/tool-execution.md (ADR 0181): the server, a webhook and a bridge
// module. ember-tsc type-checks this file, and nothing runs it.
import { createForemanServer, Vault } from '@foreman-ts/server'
import type { Principal } from '@foreman-ts/server'
import type { BridgeModule } from '@foreman-ts/cli'
import { readFile } from 'node:fs/promises'

const authenticate = async (token: string): Promise<Principal | null> => ({ id: token })
const orders = {
  find: async (id: string, options: { signal: AbortSignal }) => ({
    id,
    open: !options.signal.aborted,
  }),
}
const vault = new Vault({ key: new Uint8Array(32) })

export const inServer = () => {
  const server = createForemanServer({
    authenticate,
    tools: {
      add: ({ a, b }) => Number(a) + Number(b),
      lookup: async ({ id }, { signal }) => orders.find(String(id), { signal }),
    },
  })
  return server
}

export const byWebhook = () => {
  const server = createForemanServer({
    authenticate,
    vault,
    webhooks: { allow: ['tools.example.com'], secretRef: 'vault:webhook-secret' },
  })
  return server
}

// tools.mts
export default {
  tools: {
    read_file: {
      description: 'Reads a file on the machine of the developer.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' } } },
      run: ({ path }) => readFile(String(path), 'utf8'),
    },
  },
} satisfies BridgeModule
