// The fields of the WarpDrive schemas of the chat resources, from the resource definitions of
// @foreman-ts/protocol. This file has no WarpDrive import, so plain unit tests can check it.
import type { RelationshipDefinition } from '@foreman-ts/protocol'

/** The resources that the chat keeps in the store (decision 23). */
export const CHAT_RESOURCE_TYPES = ['session', 'turn', 'message', 'tool-call', 'approval'] as const
export type ChatResourceType = (typeof CHAT_RESOURCE_TYPES)[number]

const isChatType = (type: string): type is ChatResourceType =>
  CHAT_RESOURCE_TYPES.some(candidate => candidate === type)

/** The options of a relationship: sync, with no inverse, in the links mode of WarpDrive. */
const RELATIONSHIP = { async: false, inverse: null, linksMode: true } as const

/** A field of a schema: an attribute, or a relationship to another chat resource. */
export type SchemaField =
  | { kind: 'field'; name: string }
  | { kind: 'belongsTo' | 'hasMany'; name: string; type: string; options: typeof RELATIONSHIP }

/** The parts of a resource definition that the schema reads. */
export interface ResourceDefinition {
  attributes: Record<string, unknown>
  relationships: Record<string, RelationshipDefinition>
}

/**
 * The fields of the schema of `type`. A relationship to a resource that is not a chat resource
 * (for example `agents` of a session) stays out, because the store has no schema for it.
 */
export function schemaFields(
  _type: ChatResourceType,
  definition: ResourceDefinition,
): SchemaField[] {
  const fields: SchemaField[] = Object.keys(definition.attributes).map(name => ({
    kind: 'field',
    name,
  }))
  for (const [name, relationship] of Object.entries(definition.relationships)) {
    if (!isChatType(relationship.type)) continue
    fields.push({
      kind: relationship.many ? 'hasMany' : 'belongsTo',
      name,
      type: relationship.type,
      options: RELATIONSHIP,
    })
  }
  return fields
}
