// The MCP codecs: a skill as an MCP prompt, or as an MCP tool. The name, the description and
// the body map to MCP fields. The other fields go in `_meta`, under `FOREMAN_META_KEY`, so
// nothing is lost. The types follow the MCP specification (2025-11-25).
import { InvalidSkillError, canonicalSkill, parseSkill, splitSkill } from './model'
import type { Skill } from './model'
import type { DecodeOptions, SkillCodec } from './codec'

export type { DecodeOptions, Encoded, SkillCodec } from './codec'

/** The `_meta` key of the Foreman fields. */
export const FOREMAN_META_KEY = 'com.joegaudet.foreman/skill'

export interface McpTextContent {
  type: 'text'
  text: string
}

/** A content block. Foreman reads only text blocks. */
export type McpContent =
  | McpTextContent
  | { type: 'image' | 'audio' | 'resource' | 'resource_link'; [key: string]: unknown }

export interface McpPromptArgument {
  name: string
  title?: string
  description?: string
  required?: boolean
}

export interface McpPrompt {
  name: string
  title?: string
  description?: string
  arguments?: McpPromptArgument[]
  _meta?: Record<string, unknown>
}

export interface McpPromptMessage {
  role: 'user' | 'assistant'
  content: McpContent
}

/** A prompt (from `prompts/list`) and its messages (from `prompts/get`). */
export interface McpPromptValue {
  prompt: McpPrompt
  messages: McpPromptMessage[]
}

export interface McpTool {
  name: string
  title?: string
  description?: string
  inputSchema: { type: 'object'; properties?: Record<string, object>; required?: string[] }
  _meta?: Record<string, unknown>
}

export interface McpCallToolResult {
  content: McpContent[]
  isError?: boolean
}

/** A tool (from `tools/list`) and the result of a call (from `tools/call`). */
export interface McpToolValue {
  tool: McpTool
  result: McpCallToolResult
}

function foremanMeta(skill: Skill): Record<string, unknown> | undefined {
  const { meta, files } = splitSkill(skill)
  const { name: _name, description: _description, ...rest } = meta
  const extra: Record<string, unknown> = { ...rest }
  if (Object.keys(files).length > 0) extra['files'] = files
  return Object.keys(extra).length > 0 ? { [FOREMAN_META_KEY]: extra } : undefined
}

function readMeta(meta: Record<string, unknown> | undefined, context: string) {
  const extra = meta?.[FOREMAN_META_KEY]
  if (extra === undefined) return {}
  if (typeof extra !== 'object' || extra === null || Array.isArray(extra)) {
    throw new InvalidSkillError(
      [{ path: `/_meta/${FOREMAN_META_KEY.replace('/', '~1')}`, message: 'must be an object' }],
      context,
    )
  }
  return extra as Record<string, unknown>
}

function textOf(blocks: McpContent[]): string {
  return blocks
    .filter((block): block is McpTextContent => block.type === 'text')
    .map(block => block.text)
    .join('\n\n')
}

function build(
  base: { name: string; title?: string; description?: string; _meta?: Record<string, unknown> },
  body: string,
  options: DecodeOptions,
  context: string,
): Skill {
  const extra = readMeta(base._meta, context)
  const skill = {
    ...extra,
    name: options.name ?? base.name,
    description: base.description ?? options.description ?? base.title ?? base.name,
    body,
  }
  return canonicalSkill(parseSkill(skill, context))
}

export const mcpPrompt: SkillCodec<McpPromptValue> = {
  format: 'mcp-prompt',

  encode(skill) {
    const prompt: McpPrompt = { name: skill.name, description: skill.description }
    const meta = foremanMeta(skill)
    if (meta) prompt._meta = meta
    return {
      value: { prompt, messages: [{ role: 'user', content: { type: 'text', text: skill.body } }] },
      lost: [],
    }
  },

  decode(value, options: DecodeOptions = {}) {
    const body = textOf(value.messages.map(message => message.content))
    return build(value.prompt, body, options, 'MCP prompt')
  },
}

export const mcpTool: SkillCodec<McpToolValue> = {
  format: 'mcp-tool',

  encode(skill) {
    const tool: McpTool = {
      name: skill.name,
      description: skill.description,
      inputSchema: { type: 'object', properties: {} },
    }
    const meta = foremanMeta(skill)
    if (meta) tool._meta = meta
    return { value: { tool, result: { content: [{ type: 'text', text: skill.body }] } }, lost: [] }
  },

  decode(value, options: DecodeOptions = {}) {
    return build(value.tool, textOf(value.result.content), options, 'MCP tool')
  },
}
