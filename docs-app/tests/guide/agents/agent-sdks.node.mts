// The Claude Agent SDK sample of agents/agent-sdks.md (ADR 0181). The SDK starts Claude Code
// in a process, so this file is for Node: `ember-tsc` type-checks it, and nothing runs it.
import { ClaudeAgent } from '@foreman-ts/agent-sdk/claude'
import type { Tool } from '@foreman-ts/core'

declare const weatherTool: Tool

const claude = new ClaudeAgent({
  name: 'coder',
  options: { cwd: '/repo', model: 'claude-sonnet-4-5' },
  tools: [weatherTool],
})

export { claude }
