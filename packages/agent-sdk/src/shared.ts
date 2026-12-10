// Helpers of the agent SDK adapters: the text of a message, the last user message, and the
// earlier history as a transcript for an SDK that takes one prompt.
import type { JsonObject, JsonValue, ProviderMessage } from '@foreman-ts/protocol'

/** The text parts of a message, joined. */
export const textOf = (message: ProviderMessage): string =>
  message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

/** The index of the last user message with text, or -1. */
function lastUserIndex(history: readonly ProviderMessage[]): number {
  for (let index = history.length - 1; index >= 0; index--)
    if (history[index].role === 'user' && textOf(history[index]) !== '') return index
  return -1
}

/** The text of the last user message. */
export function lastUserText(history: readonly ProviderMessage[]): string {
  const index = lastUserIndex(history)
  return index === -1 ? '' : textOf(history[index])
}

/**
 * One prompt for an SDK that takes one prompt: the earlier text messages as a transcript, then
 * the last user message. With no earlier text, it is the last user message only.
 */
export function promptOf(history: readonly ProviderMessage[]): string {
  const index = lastUserIndex(history)
  if (index === -1) return ''
  const earlier = history
    .slice(0, index)
    .map(message => ({ role: message.role, text: textOf(message) }))
    .filter(message => message.text !== '')
    .map(message => `${message.role === 'user' ? 'User' : 'Assistant'}: ${message.text}`)
  const last = textOf(history[index])
  return earlier.length === 0
    ? last
    : `The conversation so far:\n\n${earlier.join('\n\n')}\n\n${last}`
}

/** The name of the tool of each call in the history, by the id of the call. */
export function toolNames(history: readonly ProviderMessage[]): Map<string, string> {
  const names = new Map<string, string>()
  for (const message of history)
    for (const part of message.content) if (part.type === 'tool-call') names.set(part.id, part.name)
  return names
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The text of a tool result: a string, or the text blocks of a list. */
export function resultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content))
    return content
      .flatMap(block => (isRecord(block) && typeof block.text === 'string' ? [block.text] : []))
      .join('')
  return content === undefined || content === null ? '' : JSON.stringify(content)
}

/** A JSON copy of a value. Values that JSON cannot hold become null. */
export function toJson(value: unknown): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (Array.isArray(value)) return value.map(toJson)
  if (isRecord(value)) return toJsonObject(value)
  return null
}

/** A JSON copy of an object. Fields with no value are not kept. */
export function toJsonObject(value: Record<string, unknown>): JsonObject {
  const out: JsonObject = {}
  for (const [key, item] of Object.entries(value)) if (item !== undefined) out[key] = toJson(item)
  return out
}

/** The arguments of a call from JSON text. Text that is not a JSON object gives an error. */
export function parseArguments(text: string, name: string): JsonObject {
  if (text.trim() === '') return {}
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error(`The agent gave arguments for ${name} that are not JSON.`)
  }
  if (!isRecord(value))
    throw new Error(`The agent gave arguments for ${name} that are not an object.`)
  return toJsonObject(value)
}

export { isRecord }
