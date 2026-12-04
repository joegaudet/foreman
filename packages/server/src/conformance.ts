// The scripted agents of the server under test (packages/conformance/README.md). An agent with
// `config.conformance` runs a script, not a model: `wait`, `reply` or `ask`. A host that runs
// the conformance suite gives `conformanceAgents` as `agents`. The scripts are
// `conformanceAgent` of `@foreman-ts/core/contract` (ADR 0114).
import { conformanceAgent } from '@foreman-ts/core/contract'
import type { AgentFactory } from './core'

/** The core agent of the script of `config.conformance`. An unknown script fails the turn. */
export const conformanceAgents: AgentFactory = agent =>
  conformanceAgent(agent.attributes.name, String(agent.attributes.config['conformance']))
