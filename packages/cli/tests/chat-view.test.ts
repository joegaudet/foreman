import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@foreman-ts/protocol'
import { chatReducer, initialChat } from '../src/chat-view.ts'
import type { ChatAction, ChatState } from '../src/chat-view.ts'
import type { ApiRecord } from '../src/index.ts'

const base = { v: 1, session: 's1', seq: 0, at: '2026-12-04T00:00:00.000Z' } as const

const event = (fields: Record<string, unknown>): ChatAction => ({
  type: 'event',
  event: { ...base, ...fields } as SessionEvent,
})

const record = (
  type: string,
  id: string,
  attributes: ApiRecord['attributes'],
  relationships?: ApiRecord['relationships'],
): ChatAction => ({
  type: 'record',
  record: { type, id, attributes, ...(relationships === undefined ? {} : { relationships }) },
})

const run = (actions: ChatAction[], state: ChatState = initialChat({ a1: 'Helper' })) =>
  actions.reduce(chatReducer, state)

describe('the chat view model', () => {
  it('adds the user text, and the streamed text of the agent of the turn', () => {
    const state = run([
      { type: 'user', text: 'Hi' },
      record('turn', 't1', { author: 'agent', authorId: 'a1', state: 'pending' }),
      event({ type: 'machine', machine: 'turn', id: 't1', event: 'stream', args: [] }),
      event({ type: 'token.delta', turn: 't1', message: 'm1', text: 'Hel' }),
      event({ type: 'token.delta', turn: 't1', message: 'm1', text: 'lo' }),
    ])
    expect(state.lines).toEqual([
      { kind: 'user', text: 'Hi' },
      { kind: 'agent', turn: 't1', name: 'Helper', text: 'Hello' },
    ])
    expect(state.current).toBe('t1')
  })

  it('shows each tool call with its state, and the pending approval', () => {
    const state = run([
      record('tool-call', 'c1', {
        name: 'delete_file',
        arguments: { path: 'a' },
        state: 'proposed',
      }),
      record('tool-call', 'c1', {
        name: 'delete_file',
        arguments: { path: 'a' },
        state: 'awaitingApproval',
      }),
      record(
        'approval',
        'p1',
        { state: 'pending', prompt: 'Run the tool delete_file?' },
        { toolCall: { data: { type: 'tool-call', id: 'c1' } } },
      ),
    ])
    expect(state.lines).toEqual([
      {
        kind: 'tool',
        id: 'c1',
        name: 'delete_file',
        arguments: '{"path":"a"}',
        state: 'awaitingApproval',
      },
    ])
    expect(state.approval).toEqual({
      id: 'p1',
      prompt: 'Run the tool delete_file?',
      arguments: '{"path":"a"}',
    })
    const answered = run(
      [record('approval', 'p1', { state: 'answered', prompt: 'Run the tool delete_file?' })],
      state,
    )
    expect(answered.approval).toBeNull()
  })

  it('shows the thinking text of an assistant message before the text of its turn', () => {
    const state = run([
      event({ type: 'token.delta', turn: 't1', message: 'm1', text: 'Four.' }),
      record(
        'message',
        'm1',
        {
          role: 'assistant',
          parts: [
            { type: 'thinking', text: 'Two and two.', signature: null },
            { type: 'text', text: 'Four.' },
          ],
        },
        { turn: { data: { type: 'turn', id: 't1' } } },
      ),
    ])
    expect(state.lines.map(line => line.kind)).toEqual(['thinking', 'agent'])
    expect(state.lines[0]).toEqual({ kind: 'thinking', id: 'm1', text: 'Two and two.' })
  })

  it('ends the current turn, with a line for a stop or a failure', () => {
    const start = run([
      event({ type: 'machine', machine: 'turn', id: 't1', event: 'stream', args: [] }),
    ])
    const stopped = run(
      [event({ type: 'machine', machine: 'turn', id: 't1', event: 'cancel', args: [] })],
      start,
    )
    expect(stopped.current).toBeNull()
    expect(stopped.lines.at(-1)).toEqual({ kind: 'notice', text: 'The turn stopped.' })
    const failed = run(
      [event({ type: 'machine', machine: 'turn', id: 't1', event: 'fail', args: ['No model.'] })],
      start,
    )
    expect(failed.lines.at(-1)).toEqual({ kind: 'notice', text: 'The turn failed: No model.' })
  })

  it('makes the next turn of a multi-agent turn the current turn', () => {
    const state = run([
      event({ type: 'machine', machine: 'turn', id: 't1', event: 'stream', args: [] }),
      event({ type: 'machine', machine: 'turn', id: 't1', event: 'finish', args: [] }),
      event({ type: 'machine', machine: 'turn', id: 't2', event: 'stream', args: [] }),
    ])
    expect(state.current).toBe('t2')
  })

  it('keeps the members of the presence event', () => {
    const state = run([
      event({
        type: 'presence',
        members: [
          { id: 'joe', kind: 'user', name: 'Joe' },
          { id: 'a1', kind: 'agent', name: 'Helper' },
        ],
        holder: null,
      }),
    ])
    expect(state.members).toEqual(['Joe', 'Helper'])
  })

  it('adds a notice', () => {
    expect(run([{ type: 'notice', text: 'The server is busy.' }]).lines).toEqual([
      { kind: 'notice', text: 'The server is busy.' },
    ])
  })
})
