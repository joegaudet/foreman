// The config file of step 2 of tutorial/index.md (ADR 0181). ember-tsc type-checks it, and
// nothing runs it.
// foreman.config.ts
import type { ForemanConfig } from '@foreman-ts/cli'

export default {
  providers: [{ name: 'anthropic', kind: 'anthropic', credentialRef: 'env:ANTHROPIC_API_KEY' }],
  agents: [
    {
      name: 'Helper',
      kind: 'loop',
      model: 'claude-sonnet-4-5',
      provider: 'anthropic',
      instructions: 'Answer in short sentences.',
    },
  ],
} satisfies ForemanConfig
