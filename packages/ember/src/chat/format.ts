// Text formats of the chat: cost, tokens and JSON values.
import type { JsonValue, Usage } from '@foreman-ts/protocol'

/** A cost in US dollars. A cost below one cent gets four decimals. */
export function formatCost(usd: number): string {
  const digits = usd > 0 && usd < 0.01 ? 4 : 2
  return `$${usd.toFixed(digits)}`
}

/** The input and output tokens of a turn. */
export function formatTokens(usage: Pick<Usage, 'inputTokens' | 'outputTokens'>): string {
  const n = (value: number) => value.toLocaleString('en-US')
  return `${n(usage.inputTokens)} in, ${n(usage.outputTokens)} out`
}

/** A JSON value as text: a string as it is, other values with an indent of two spaces. */
export function formatJson(value: JsonValue | undefined): string {
  if (typeof value === 'string') return value
  return JSON.stringify(value ?? null, null, 2)
}
