// The WarpDrive schemas of the chat resources (decision 23, ADR 0034). Sessions, turns,
// messages, tool calls and approvals are JSON:API resources. The schemas come from `RESOURCES`
// of @foreman-ts/protocol, so they have the same fields as the server. The Dovetail feed puts
// the resources in the store (`ForemanFeed.sink(storeSink(store))`).
//
// The host gives `withDefaults` of `@warp-drive/core/reactive`. So this package imports no
// WarpDrive module, and an app with no WarpDrive build config can still use the chat:
//
//   import { withDefaults } from '@warp-drive/core/reactive'
//   const Store = useRecommendedStore({ cache: JSONAPICache, schemas: foremanSchemas(withDefaults) })
import { RESOURCES } from '@foreman-ts/protocol'
import { CHAT_RESOURCE_TYPES, schemaFields } from './schema-fields.ts'
import type { ChatResourceType, SchemaField } from './schema-fields.ts'

export { CHAT_RESOURCE_TYPES } from './schema-fields.ts'
export type { ChatResourceType } from './schema-fields.ts'

/** The schema that `withDefaults` completes: a type and its fields. */
export interface PartialSchema {
  type: ChatResourceType
  fields: SchemaField[]
}

/** The schemas of the chat resources, for `useRecommendedStore({ schemas })`. */
export function foremanSchemas<S>(withDefaults: (schema: PartialSchema) => S): S[] {
  return CHAT_RESOURCE_TYPES.map(type =>
    withDefaults({ type, fields: schemaFields(type, RESOURCES[type]) }),
  )
}
