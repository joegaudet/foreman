// The server module of agents/local-claude-code.md (ADR 0181). It starts Claude Code, so
// ember-tsc type-checks it, and nothing runs it.
// foreman.server.ts
import type { DevModuleOptions } from '@foreman-ts/cli'
import { ClaudeAgent } from '@foreman-ts/agent-sdk/claude'

// Claude Code uses the login of this computer only when there is no API key.
const { ANTHROPIC_API_KEY: _key, ...env } = process.env

export default {
  agents: agent => {
    const { name, kind, model, instructions } = agent.attributes
    if (kind !== 'sdk') throw new Error(`This module has no agent of the kind ${kind}.`)
    return new ClaudeAgent({
      name,
      options: {
        env,
        cwd: process.cwd(),
        ...(model === null ? {} : { model }),
        ...(instructions === null ? {} : { systemPrompt: instructions }),
        // Claude Code can read files with no question. Other tools follow its permission rules.
        allowedTools: ['Read', 'Glob', 'Grep'],
      },
    })
  },
} satisfies DevModuleOptions
