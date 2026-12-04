// The prompt of a CLI agent: a CLI agent takes one prompt, so the earlier text messages go in
// front of the last user message as a transcript.
import type { ProviderMessage } from '@foreman-ts/protocol'

const textOf = (message: ProviderMessage): string =>
  message.content.flatMap(part => (part.type === 'text' ? [part.text] : [])).join('')

/** The earlier text messages as a transcript, then the last user message. */
export function promptOf(history: readonly ProviderMessage[]): string {
  let index = history.length - 1
  while (index >= 0 && !(history[index].role === 'user' && textOf(history[index]) !== '')) index--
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
