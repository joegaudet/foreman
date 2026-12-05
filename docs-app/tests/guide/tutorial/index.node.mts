// The server module of step 2 of tutorial/index.md (ADR 0181). ember-tsc type-checks it, and
// nothing runs it.
// foreman.server.mjs
import { loopAgents } from '@foreman-ts/server'
import { AnthropicProvider } from '@foreman-ts/provider-anthropic'

export default {
  agents: loopAgents({
    // With no vault, `secret` is null. This module reads the key from the environment.
    createProvider: () => new AnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY ?? '' }),
  }),
}
