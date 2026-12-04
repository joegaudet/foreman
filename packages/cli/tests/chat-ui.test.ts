import { createElement } from 'react'
import { renderToString } from 'ink'
import { describe, expect, it } from 'vitest'
import { ChatView } from '../src/chat-ui.ts'
import { initialChat } from '../src/chat-view.ts'
import type { ChatState } from '../src/chat-view.ts'

const state: ChatState = {
  ...initialChat({ a1: 'Helper' }),
  members: ['Joe', 'Helper'],
  lines: [
    { kind: 'user', text: 'Delete a.txt' },
    { kind: 'thinking', id: 'm1', text: 'The user asks for a delete.' },
    { kind: 'agent', turn: 't1', name: 'Helper', text: 'I delete it.' },
    {
      kind: 'tool',
      id: 'c1',
      name: 'delete_file',
      arguments: '{"path":"a.txt"}',
      state: 'running',
    },
    { kind: 'notice', text: 'The turn stopped.' },
  ],
}

const view = (props: Partial<Parameters<typeof ChatView>[0]> = {}) =>
  renderToString(createElement(ChatView, { state, input: '', busy: false, ...props }), {
    columns: 100,
  })

describe('ChatView', () => {
  it('shows the members, the lines, the thinking text and the tool calls', () => {
    const text = view({ input: 'Hel' })
    for (const part of [
      'In the session: Joe, Helper',
      '> Delete a.txt',
      '(thinking) The user asks for a delete.',
      'Helper: I delete it.',
      'Tool delete_file {"path":"a.txt"}: running',
      'The turn stopped.',
      '> Hel',
    ])
      expect(text).toContain(part)
  })

  it('shows how to stop while the agent works, and the pending approval', () => {
    expect(view({ busy: true })).toContain('Press Esc to stop the turn.')
    const asking = view({
      state: {
        ...state,
        approval: { id: 'p1', prompt: 'Run the tool delete_file?', arguments: '{}' },
      },
    })
    expect(asking).toContain('Run the tool delete_file? {} [y/N]')
  })
})
