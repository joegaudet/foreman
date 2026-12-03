// The JSON Schemas of the skill frontmatter (ADR 0007) and of the livery file (ADR 0006).
// `@foreman-ts/skills` and `@foreman-ts/livery` use them, and so do the Ruby and Python hosts
// (json/*.schema.json). ADR 0012 says why they are in this package.
import type { JsonSchema } from './resources'

const trigger: JsonSchema = {
  oneOf: ['glob', 'route', 'keyword', 'agent'].map(kind => ({
    type: 'object',
    required: [kind],
    additionalProperties: false,
    properties: { [kind]: { type: 'string', minLength: 1 } },
  })),
}

/**
 * The frontmatter of a `SKILL.md` file: the Agent Skills fields (`name`, `description`,
 * `license`, `compatibility`, `metadata`, `allowed-tools`) and the optional Foreman fields
 * (`tools`, `rules`, `livery`, `model`, `triggers`, `pinned`).
 */
export const skillSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://joegaudet.com/foreman/schemas/skill.schema.json',
  title: 'Foreman skill',
  type: 'object',
  required: ['name', 'description'],
  additionalProperties: false,
  properties: {
    name: {
      description: 'Lower-case letters, digits and single hyphens. The name of the folder.',
      type: 'string',
      minLength: 1,
      maxLength: 64,
      pattern: '^[a-z0-9]+(-[a-z0-9]+)*$',
    },
    description: {
      description: 'What the skill does and when to use it.',
      type: 'string',
      minLength: 1,
      maxLength: 1024,
    },
    license: { type: 'string' },
    compatibility: { type: 'string', maxLength: 500 },
    metadata: { type: 'object', additionalProperties: { type: 'string' } },
    'allowed-tools': { description: 'Tool names, with a space between them.', type: 'string' },
    tools: {
      description: 'Foreman: the tools that the skill gives to the agent.',
      type: 'array',
      items: { type: 'string', minLength: 1 },
    },
    rules: {
      description: 'Foreman: the rules that apply when the skill is active.',
      type: 'array',
      items: { type: 'string', minLength: 1 },
    },
    livery: { description: 'Foreman: the name of a livery.', type: 'string', minLength: 1 },
    model: {
      description: 'Foreman: hints for the choice of model.',
      type: 'object',
      additionalProperties: false,
      properties: {
        prefer: { type: 'array', items: { type: 'string', minLength: 1 } },
        minContextTokens: { type: 'integer', minimum: 1 },
      },
    },
    triggers: {
      description: 'Foreman: the skill becomes active when a trigger matches.',
      type: 'array',
      items: trigger,
    },
    pinned: { description: 'Foreman: an admin pinned the skill on.', type: 'boolean' },
  },
} as const satisfies JsonSchema

const color: JsonSchema = { type: 'string', minLength: 1, description: 'A CSS color.' }

const tokenSet: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: Object.fromEntries(
    [
      'background',
      'foreground',
      'primary',
      'primaryForeground',
      'muted',
      'mutedForeground',
      'accent',
      'accentForeground',
      'border',
      'ring',
    ].map(name => [name, color]),
  ),
}

export const INDICATOR_PRESETS = ['orb', 'bars', 'ring', 'waveform'] as const
export const LAUNCHER_MODES = ['bubble', 'side-panel', 'full-page', 'inline'] as const

/** A livery file: tokens (light and dark), personas and the launcher. */
export const liverySchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://joegaudet.com/foreman/schemas/livery.schema.json',
  title: 'Foreman livery',
  type: 'object',
  required: ['name', 'tokens', 'launcher'],
  additionalProperties: false,
  properties: {
    $schema: { type: 'string' },
    name: { type: 'string', minLength: 1 },
    tokens: {
      description: 'Values for the Joinery tokens.',
      type: 'object',
      required: ['light', 'dark'],
      additionalProperties: false,
      properties: {
        light: tokenSet,
        dark: tokenSet,
        fonts: {
          type: 'object',
          additionalProperties: false,
          properties: {
            body: { type: 'string' },
            heading: { type: 'string' },
            mono: { type: 'string' },
          },
        },
        radius: { type: 'string', enum: ['none', 'small', 'medium', 'large', 'full'] },
        density: { type: 'string', enum: ['compact', 'comfortable', 'spacious'] },
      },
    },
    personas: {
      type: 'array',
      items: {
        type: 'object',
        required: ['agent', 'name'],
        additionalProperties: false,
        properties: {
          agent: { description: 'The id of the agent.', type: 'string', minLength: 1 },
          name: { type: 'string', minLength: 1 },
          avatar: { type: 'string', format: 'uri-reference' },
          accent: color,
          greeting: { type: 'string' },
          voice: { description: 'The name of a voice of the TTS adapter.', type: 'string' },
          indicator: { type: 'string', enum: [...INDICATOR_PRESETS] },
        },
      },
    },
    launcher: {
      type: 'object',
      required: ['mode'],
      additionalProperties: false,
      properties: {
        mode: { type: 'string', enum: [...LAUNCHER_MODES] },
        logo: { type: 'string', format: 'uri-reference' },
        header: { type: 'string' },
      },
    },
  },
} as const satisfies JsonSchema
