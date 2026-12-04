// The registry (ADR 0008): tools, rules, skills, agents, providers, MCP servers, hooks and
// liveries. Each one is a JSON:API resource. The registry adds its own rules to the checks of
// the resource service: unique names, credential references and the livery JSON Schema.
import type { ResourceType, Trigger } from '@foreman-ts/protocol'
import { ResourceError } from './errors'
import type { AttributesOf, RecordOf } from './records'
import { Resources } from './resources'
import type { ResourceChange, ResourceRule, ResourcesOptions } from './resources'
import { liveryProblem, skillProblem } from './validate'

/** The kinds of the registry, in the order of the plan. */
export const REGISTRY_KINDS = [
  'tool',
  'rule',
  'skill',
  'agent',
  'provider',
  'mcp-server',
  'hook',
  'livery',
] as const satisfies readonly ResourceType[]
export type RegistryKind = (typeof REGISTRY_KINDS)[number]

/** True when `type` is a kind of the registry. */
export function isRegistryKind(type: string): type is RegistryKind {
  return REGISTRY_KINDS.some(kind => kind === type)
}

/**
 * A credential reference: a scheme and a name, as `vault:anthropic` or `env:OPENAI_API_KEY`.
 * A raw key (as `sk-…`) has no scheme, so the registry refuses it (ADR 0025).
 */
export const CREDENTIAL_REF = /^[a-z][a-z0-9-]*:[A-Za-z0-9_./-]{1,200}$/

/** True when `record` is a record of `kind`. */
function is<K extends ResourceType>(record: { type: string }, kind: K): record is RecordOf<K> {
  return record.type === kind
}

function nameOf(record: { attributes: object }): string | null {
  const attributes: Record<string, unknown> = { ...record.attributes }
  const name = attributes['name']
  return typeof name === 'string' ? name : null
}

const invalid = (field: string, message: string) =>
  new ResourceError('invalid', message, `/data/attributes/${field}`)

/** The frontmatter of a SKILL.md file, as the skill JSON Schema describes it. */
export interface SkillFrontmatter {
  name: string
  description: string
  license?: string
  compatibility?: string
  metadata?: Record<string, string>
  'allowed-tools'?: string
  tools?: string[]
  rules?: string[]
  livery?: string
  model?: { prefer?: string[]; minContextTokens?: number }
  triggers?: Trigger[]
  pinned?: boolean
}

export type RegistryOptions = ResourcesOptions

export class Registry {
  /** The resource service of the registry. The server uses it for the other types too. */
  readonly resources: Resources

  constructor(options: RegistryOptions = {}) {
    const resources: Resources = new Resources({
      ...options,
      rules: [this.#rule(() => resources), ...(options.rules ?? [])],
    })
    this.resources = resources
  }

  #rule(resources: () => Resources): ResourceRule {
    return async (type, next, before) => {
      if (!isRegistryKind(type)) return
      const name = nameOf(next)
      if (name !== null && (before === null || nameOf(before) !== name)) {
        const others = await resources().list(type)
        if (others.some(other => other.id !== next.id && nameOf(other) === name))
          throw new ResourceError(
            'conflict',
            `A ${type} with the name ${name} exists.`,
            '/data/attributes/name',
          )
      }
      if (
        is(next, 'tool') &&
        next.attributes.execution === 'webhook' &&
        !next.attributes.webhookUrl
      )
        throw invalid('webhookUrl', 'A webhook tool needs a webhookUrl.')
      if (is(next, 'provider')) {
        const ref = next.attributes.credentialRef
        if (ref !== null && !CREDENTIAL_REF.test(ref))
          throw invalid(
            'credentialRef',
            'A credentialRef names a secret, as vault:<name>. It is never the secret.',
          )
      }
      if (is(next, 'mcp-server')) {
        if (next.attributes.transport === 'stdio' && !next.attributes.command)
          throw invalid('command', 'A stdio MCP server needs a command.')
        if (next.attributes.transport === 'streamable-http' && !next.attributes.url)
          throw invalid('url', 'A Streamable HTTP MCP server needs a url.')
      }
      if (is(next, 'livery')) {
        const problem = liveryProblem(next.attributes.document)
        if (problem !== null) throw invalid('document', `The livery is not valid: ${problem}`)
      }
    }
  }

  onChange(listener: (change: ResourceChange) => void): () => void {
    return this.resources.onChange(listener)
  }

  list<K extends RegistryKind>(kind: K): Promise<RecordOf<K>[]> {
    return this.resources.list(kind)
  }

  get<K extends RegistryKind>(kind: K, id: string): Promise<RecordOf<K> | null> {
    return this.resources.get(kind, id)
  }

  /** The resource of `kind` with `name`, or null. */
  async findByName<K extends RegistryKind>(kind: K, name: string): Promise<RecordOf<K> | null> {
    const records = await this.resources.list(kind)
    return records.find(record => nameOf(record) === name) ?? null
  }

  /** Registers a resource from a JSON:API body. */
  create<K extends RegistryKind>(kind: K, body: unknown): Promise<RecordOf<K>> {
    return this.resources.create(kind, body)
  }

  /** Changes a resource from a JSON:API body. */
  update<K extends RegistryKind>(kind: K, id: string, body: unknown): Promise<RecordOf<K>> {
    return this.resources.update(kind, id, body)
  }

  delete(kind: RegistryKind, id: string): Promise<boolean> {
    return this.resources.delete(kind, id)
  }

  /**
   * Registers a skill from the frontmatter and the body of a SKILL.md file. The skill JSON
   * Schema checks the frontmatter. A skill with the same name gets a new version.
   */
  async importSkill(frontmatter: unknown, body: string): Promise<RecordOf<'skill'>> {
    const problem = skillProblem(frontmatter)
    if (problem !== null) throw invalid('name', `The frontmatter is not valid: ${problem}`)
    const skill = toSkillFrontmatter(frontmatter)
    const allowed = skill['allowed-tools']?.split(/\s+/).filter(Boolean) ?? []
    const attributes: Partial<AttributesOf['skill']> = {
      name: skill.name,
      description: skill.description,
      body,
      tools: [...new Set([...(skill.tools ?? []), ...allowed])],
      triggers: skill.triggers ?? [],
      pinned: skill.pinned ?? false,
    }
    const existing = await this.findByName('skill', skill.name)
    return existing === null
      ? this.resources.insert('skill', { attributes })
      : this.resources.patch('skill', existing.id, attributes)
  }
}

/** The frontmatter, after the schema check. */
function toSkillFrontmatter(value: unknown): SkillFrontmatter {
  const record: Record<string, unknown> =
    typeof value === 'object' && value !== null ? { ...value } : {}
  const strings = (key: string) => {
    const list = record[key]
    return Array.isArray(list)
      ? list.filter((item): item is string => typeof item === 'string')
      : undefined
  }
  const triggers = record['triggers']
  const frontmatter: SkillFrontmatter = {
    name: String(record['name']),
    description: String(record['description']),
  }
  const allowed = record['allowed-tools']
  if (typeof allowed === 'string') frontmatter['allowed-tools'] = allowed
  const tools = strings('tools')
  if (tools !== undefined) frontmatter.tools = tools
  if (Array.isArray(triggers)) frontmatter.triggers = triggers.filter(isTrigger)
  if (typeof record['pinned'] === 'boolean') frontmatter.pinned = record['pinned']
  return frontmatter
}

function isTrigger(value: unknown): value is Trigger {
  if (typeof value !== 'object' || value === null) return false
  const entries = Object.entries(value)
  return (
    entries.length === 1 &&
    ['glob', 'route', 'keyword', 'agent'].includes(entries[0]?.[0] ?? '') &&
    typeof entries[0]?.[1] === 'string'
  )
}
