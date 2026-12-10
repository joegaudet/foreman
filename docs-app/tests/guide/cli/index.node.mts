// The Node-only sample of cli/index.md (ADR 0181): a config file of `foreman apply`.
// ember-tsc checks its types; nothing runs it.
import type { ForemanConfig } from '@foreman-ts/cli'

export default {
  providers: [{ name: 'local', kind: 'ollama', baseUrl: 'http://localhost:11434' }],
  tools: [{ name: 'read_file', execution: 'bridge', approval: 'auto' }],
  skills: [{ file: 'skills/release-notes/SKILL.md' }],
  agents: [
    { name: 'Helper', kind: 'loop', model: 'llama3', provider: 'local', tools: ['read_file'] },
  ],
} satisfies ForemanConfig
