// @foreman-ts/agent-acp: Foreman agents on CLI agents (Claude Code, Codex, Gemini CLI), over ACP
// and over plain stdio. Node only.
export { AcpAgent } from './acp'
export type { AcpAgentConfig } from './acp'
export { StdioAgent } from './stdio'
export type { StdioAgentConfig } from './stdio'
export type { CommandConfig } from './process'
export { promptOf } from './prompt'
