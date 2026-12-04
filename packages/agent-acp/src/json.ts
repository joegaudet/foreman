// JSON copies of values from a CLI agent.
import type { JsonObject, JsonValue } from '@foreman-ts/protocol'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A JSON copy of a value. Values that JSON cannot hold become null. */
export function toJson(value: unknown): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (Array.isArray(value)) return value.map(toJson)
  if (isRecord(value)) return toJsonObject(value)
  return null
}

/** A JSON copy of an object. A value that is not an object gives an empty object. */
export function toJsonObject(value: unknown): JsonObject {
  const out: JsonObject = {}
  if (!isRecord(value)) return out
  for (const [key, item] of Object.entries(value)) if (item !== undefined) out[key] = toJson(item)
  return out
}
