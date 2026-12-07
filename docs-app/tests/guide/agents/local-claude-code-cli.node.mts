// The CLI agent samples of agents/local-claude-code.md (ADR 0181). They start processes, so
// ember-tsc type-checks it, and nothing runs it.
import { AcpAgent, StdioAgent } from '@foreman-ts/agent-acp'

const { ANTHROPIC_API_KEY: _key, ...env } = process.env

const acp = new AcpAgent({
  name: 'claude-code',
  command: 'npx',
  args: ['-y', '@zed-industries/claude-code-acp'],
  env,
  keepSession: true,
})

const stdio = new StdioAgent({
  name: 'claude',
  command: 'claude',
  promptArgs: prompt => ['-p', prompt],
  env,
})

export { acp, stdio }
