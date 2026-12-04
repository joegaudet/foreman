// The link to @foreman-ts/core (ADR 0027). An `AgentFactory` gives the core `Agent` of an
// agent resource; the runtime runs it and sends its events to the clients. `loopAgents` makes
// a `LoopAgent` with the provider of the agent and the secret of the vault.
import { LoopAgent } from '@foreman-ts/core'
import type { Agent, LoopAgentConfig, Provider, SkillEntry, Tool } from '@foreman-ts/core'
import type { ContentPart, MessagePart, ProviderMessage } from '@foreman-ts/protocol'
import type { RecordOf, Registry } from '@foreman-ts/registry'
import type { Vault } from './vault'

/** What an agent factory gets with the agent resource. */
export interface AgentContext {
  /** The tools of the agent, from the registry. Each one runs where its resource says. */
  tools: Tool[]
  session: RecordOf<'session'>
  registry: Registry
}

/** Gives the core Agent of an agent resource, for one turn. */
export type AgentFactory = (
  agent: RecordOf<'agent'>,
  context: AgentContext,
) => Agent | Promise<Agent>

export interface LoopAgentsOptions {
  /** Makes the provider of a provider resource, with the secret of its credential reference. */
  createProvider(input: {
    provider: RecordOf<'provider'>
    secret: string | null
    agent: RecordOf<'agent'>
  }): Provider | Promise<Provider>
  /** Resolves the `credentialRef` of the provider. */
  vault?: Vault
  /** More settings of each LoopAgent: budgets, price, trim, summary, retry. */
  config?(agent: RecordOf<'agent'>): Partial<LoopAgentConfig>
}

/** An agent factory of LoopAgents. An agent with no provider fails its turn. */
export function loopAgents(options: LoopAgentsOptions): AgentFactory {
  return async (agent, { tools, registry, session }) => {
    const providerId = agent.relationships?.provider?.data?.id
    const provider = providerId === undefined ? null : await registry.get('provider', providerId)
    if (provider === null) throw new Error(`The agent ${agent.attributes.name} has no provider.`)
    const ref = provider.attributes.credentialRef
    const secret = ref === null ? null : ((await options.vault?.resolve(ref)) ?? null)
    const instructions = agent.attributes.instructions
    const skills = await skillIndex(agent, registry, session)
    return new LoopAgent({
      name: agent.attributes.name,
      provider: await options.createProvider({ provider, secret, agent }),
      model: agent.attributes.model ?? '',
      ...(instructions === null ? {} : { instructions }),
      tools,
      ...(skills.length > 0 ? { skills } : {}),
      ...options.config?.(agent),
    })
  }
}

/**
 * The skill index of an agent: the name and the description of each enabled skill that the
 * agent names, or of each enabled skill of the registry when the agent names none. The skill
 * lists of the session (ADR 0101) come last: a name in `enabled` goes in, and a name in
 * `disabled` goes out.
 */
export async function skillIndex(
  agent: RecordOf<'agent'>,
  registry: Registry,
  session?: RecordOf<'session'>,
): Promise<SkillEntry[]> {
  const named = agent.relationships?.skills?.data.map(ref => ref.id) ?? []
  const { enabled = [], disabled = [] } = session?.attributes.skills ?? {}
  const skills = await registry.list('skill')
  return skills
    .filter(
      skill =>
        enabled.includes(skill.attributes.name) ||
        (skill.attributes.enabled && (named.length === 0 || named.includes(skill.id))),
    )
    .filter(skill => !disabled.includes(skill.attributes.name))
    .map(skill => ({ name: skill.attributes.name, description: skill.attributes.description }))
}

/**
 * The history of a session for a model: the text of the user and assistant messages. Tool
 * messages and other parts stay in the store, but the model does not get them (ADR 0027).
 */
export function providerHistory(messages: readonly RecordOf<'message'>[]): ProviderMessage[] {
  const history: ProviderMessage[] = []
  for (const message of messages) {
    const role = message.attributes.role
    if (role !== 'user' && role !== 'assistant') continue
    const content: ContentPart[] = message.attributes.parts.flatMap(part =>
      part.type === 'text' && part.text !== '' ? [{ type: 'text' as const, text: part.text }] : [],
    )
    if (content.length > 0) history.push({ role, content })
  }
  return history
}

/**
 * The role and the parts of a message of the core. An assistant message keeps its text and
 * its tool calls. A message of tool results becomes a `tool` message with the text of each
 * result.
 */
export function messageOf(
  message: ProviderMessage,
  toolCallId: (coreId: string) => string,
): { role: 'user' | 'assistant' | 'tool'; parts: MessagePart[] } {
  const parts: MessagePart[] = []
  let results = false
  for (const part of message.content) {
    if (part.type === 'text') parts.push({ type: 'text', text: part.text })
    else if (part.type === 'tool-call')
      parts.push({ type: 'tool-call', toolCall: toolCallId(part.id) })
    else if (part.type === 'tool-result') {
      results = true
      parts.push({ type: 'text', text: part.result })
    }
  }
  return { role: results ? 'tool' : message.role, parts }
}
