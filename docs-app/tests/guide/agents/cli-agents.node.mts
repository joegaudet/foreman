// The samples of agents/cli-agents.md (ADR 0181). A CLI agent is a process, so this file is for
// Node: `ember-tsc` type-checks it, and nothing runs it.
import { AcpAgent, StdioAgent } from '@foreman-ts/agent-acp'

const agent = new AcpAgent({
  name: 'claude-code',
  command: 'npx',
  args: ['-y', '@zed-industries/claude-code-acp'],
  cwd: '/repo',
  keepSession: true,
})
// When the Foreman session ends:
agent.close()

const claude = new StdioAgent({
  name: 'claude',
  command: 'claude',
  promptArgs: prompt => ['-p', prompt],
})

export { agent, claude }
