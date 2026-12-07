// The config file of agents/local-claude-code.md (ADR 0181).
// ember-tsc type-checks it, and nothing runs it.
// foreman.config.ts
import type { ForemanConfig } from '@foreman-ts/cli'

export default {
  agents: [
    {
      name: 'Claude',
      kind: 'sdk',
      model: 'sonnet',
      instructions: 'You help with the code in this folder. Answer in short sentences.',
    },
  ],
} satisfies ForemanConfig
