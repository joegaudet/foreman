import { describe, expect, it } from 'vitest'
import type { JsonObject, MessagePart, ProviderMessage } from '@foreman-ts/protocol'
import { modelHistory, storedMessage } from '../src/index.ts'
import type { StoredMessage } from '../src/index.ts'

const calls: Record<string, { name: string; arguments: JsonObject }> = {
  'tc-1': { name: 'weather', arguments: { city: 'Halifax' } },
  'tc-2': { name: 'time', arguments: {} },
  'tc-3': { name: 'weather', arguments: { city: 'Oslo' } },
}
const lookup = (id: string) => calls[id]

const msg = (role: StoredMessage['role'], ...parts: MessagePart[]): StoredMessage => ({
  role,
  parts,
})
const text = (value: string): MessagePart => ({ type: 'text', text: value })

describe('modelHistory', () => {
  it('gives the tool calls and their results to the model, with the name and the arguments', () => {
    const history = modelHistory(
      [
        msg('system', text('A note of the server.')),
        msg('user', text('Weather and time?')),
        msg(
          'assistant',
          text('I will look.'),
          { type: 'tool-call', toolCall: 'tc-1' },
          { type: 'tool-call', toolCall: 'tc-2' },
        ),
        msg('tool', { type: 'tool-result', toolCall: 'tc-1', result: 'Cold', error: null }),
        msg('tool', {
          type: 'tool-result',
          toolCall: 'tc-2',
          result: { hour: 9 },
          error: 'Clock is off.',
        }),
        msg('assistant', text('Cold, and the clock is off.')),
      ],
      lookup,
    )
    expect(history).toEqual<ProviderMessage[]>([
      { role: 'user', content: [{ type: 'text', text: 'Weather and time?' }] },
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'I will look.' },
          { type: 'tool-call', id: 'tc-1', name: 'weather', arguments: { city: 'Halifax' } },
          { type: 'tool-call', id: 'tc-2', name: 'time', arguments: {} },
        ],
      },
      {
        role: 'user',
        content: [
          { type: 'tool-result', id: 'tc-1', result: 'Cold' },
          { type: 'tool-result', id: 'tc-2', result: 'Clock is off.', isError: true },
        ],
      },
      { role: 'assistant', content: [{ type: 'text', text: 'Cold, and the clock is off.' }] },
    ])
  })

  it('gives a result that is not a string as JSON', () => {
    const history = modelHistory(
      [
        msg('assistant', { type: 'tool-call', toolCall: 'tc-1' }),
        msg('tool', { type: 'tool-result', toolCall: 'tc-1', result: { temp: -3 } }),
      ],
      lookup,
    )
    expect(history.at(-1)).toEqual({
      role: 'user',
      content: [{ type: 'tool-result', id: 'tc-1', result: '{"temp":-3}' }],
    })
  })

  it('drops a call with no result, a result with no call, and a call that it cannot find', () => {
    const history = modelHistory(
      [
        msg('user', text('Go')),
        msg(
          'assistant',
          text('Two calls.'),
          { type: 'tool-call', toolCall: 'tc-1' },
          { type: 'tool-call', toolCall: 'tc-3' },
          { type: 'tool-call', toolCall: 'tc-missing' },
        ),
        msg('tool', { type: 'tool-result', toolCall: 'tc-1', result: 'Cold' }),
        msg('tool', { type: 'tool-result', toolCall: 'tc-missing', result: 'x' }),
        msg('user', text('Stop.')),
        msg('tool', { type: 'tool-result', toolCall: 'tc-2', result: 'late' }),
        msg('assistant', { type: 'tool-call', toolCall: 'tc-2' }),
      ],
      lookup,
    )
    expect(history).toEqual<ProviderMessage[]>([
      { role: 'user', content: [{ type: 'text', text: 'Go' }] },
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'Two calls.' },
          { type: 'tool-call', id: 'tc-1', name: 'weather', arguments: { city: 'Halifax' } },
        ],
      },
      { role: 'user', content: [{ type: 'tool-result', id: 'tc-1', result: 'Cold' }] },
      { role: 'user', content: [{ type: 'text', text: 'Stop.' }] },
    ])
  })
})

describe('modelHistory and thinking', () => {
  it('keeps each signed thinking part first, and drops a thinking part with no signature', () => {
    const history = modelHistory(
      [
        msg('user', text('Weather?')),
        msg(
          'assistant',
          { type: 'thinking', text: 'Unsigned.', signature: null },
          { type: 'thinking', text: 'The user wants the weather.', signature: 'sig-1' },
          text('I will look.'),
          { type: 'tool-call', toolCall: 'tc-1' },
        ),
        msg('tool', { type: 'tool-result', toolCall: 'tc-1', result: 'Cold' }),
      ],
      lookup,
    )
    expect(history[1]).toEqual<ProviderMessage>({
      role: 'assistant',
      content: [
        { type: 'thinking', text: 'The user wants the weather.', signature: 'sig-1' },
        { type: 'text', text: 'I will look.' },
        { type: 'tool-call', id: 'tc-1', name: 'weather', arguments: { city: 'Halifax' } },
      ],
    })
  })

  it('drops an assistant message that has only thinking', () => {
    const history = modelHistory(
      [
        msg('user', text('Go')),
        msg(
          'assistant',
          { type: 'thinking', text: 'Hmm.', signature: 'sig' },
          {
            type: 'tool-call',
            toolCall: 'tc-1',
          },
        ),
      ],
      lookup,
    )
    expect(history).toEqual<ProviderMessage[]>([
      { role: 'user', content: [{ type: 'text', text: 'Go' }] },
    ])
  })
})

describe('storedMessage and thinking', () => {
  it('keeps a thinking part with its signature', () => {
    expect(
      storedMessage(
        {
          role: 'assistant',
          content: [
            { type: 'thinking', text: 'Hmm.', signature: 'sig' },
            { type: 'text', text: 'Yes.' },
          ],
        },
        id => id,
      ),
    ).toEqual({
      role: 'assistant',
      parts: [
        { type: 'thinking', text: 'Hmm.', signature: 'sig' },
        { type: 'text', text: 'Yes.' },
      ],
    })
  })
})

describe('storedMessage', () => {
  it('keeps the tool calls by their stored id and the results as tool-result parts', () => {
    const ids: Record<string, string> = { 'call-1': 'tc-1' }
    expect(
      storedMessage(
        {
          role: 'assistant',
          content: [
            { type: 'text', text: 'Look.' },
            { type: 'tool-call', id: 'call-1', name: 'weather', arguments: {} },
          ],
        },
        id => ids[id] ?? id,
      ),
    ).toEqual({
      role: 'assistant',
      parts: [
        { type: 'text', text: 'Look.' },
        { type: 'tool-call', toolCall: 'tc-1' },
      ],
    })
    expect(
      storedMessage(
        {
          role: 'user',
          content: [
            { type: 'tool-result', id: 'call-1', result: 'Cold' },
            { type: 'tool-result', id: 'call-2', result: 'Disk full', isError: true },
          ],
        },
        id => ids[id] ?? id,
      ),
    ).toEqual({
      role: 'tool',
      parts: [
        { type: 'tool-result', toolCall: 'tc-1', result: 'Cold', error: null },
        { type: 'tool-result', toolCall: 'call-2', result: null, error: 'Disk full' },
      ],
    })
  })

  it('makes a round trip with modelHistory', () => {
    const turn: ProviderMessage[] = [
      { role: 'user', content: [{ type: 'text', text: 'Weather?' }] },
      {
        role: 'assistant',
        content: [
          { type: 'tool-call', id: 'tc-1', name: 'weather', arguments: { city: 'Halifax' } },
        ],
      },
      { role: 'user', content: [{ type: 'tool-result', id: 'tc-1', result: 'Cold' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'Cold.' }] },
    ]
    const stored = turn.map(message => storedMessage(message, id => id))
    expect(modelHistory(stored, lookup)).toEqual(turn)
  })
})
