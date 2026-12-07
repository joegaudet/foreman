// The agent of the demo. It has no provider: Claude Code is the model and the loop.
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
