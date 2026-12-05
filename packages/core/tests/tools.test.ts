import { describe, expect, it } from 'vitest'
import type { Tool, ToolContext } from '../src/index.ts'
import { FETCH_OUTPUT_TOOL, MemoryOutputStore, ToolRouter } from '../src/index.ts'

const context = (id = 'c1'): ToolContext => ({
  toolCallId: id,
  turnId: 't1',
  signal: new AbortController().signal,
})

const echo: Tool = {
  name: 'echo',
  description: 'Gives back the text.',
  inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
  run: args => args.text ?? null,
}
const add: Tool = {
  name: 'add',
  description: 'Adds two numbers.',
  inputSchema: { type: 'object' },
  approval: 'ask',
  run: async args => ({ sum: Number(args.a) + Number(args.b) }),
}

describe('ToolRouter', () => {
  it('gives the tool definitions in the order of their names, for a stable prompt prefix', () => {
    const router = new ToolRouter([echo, add])
    expect(router.definitions().map(tool => tool.name)).toEqual(['add', 'echo'])
    expect(router.definitions()[1]).toEqual({
      name: 'echo',
      description: 'Gives back the text.',
      inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
    })
  })

  it('refuses two tools with the same name', () => {
    expect(() => new ToolRouter([echo, echo])).toThrow('ToolRouter: the tool echo exists')
  })

  it('decides the approval of a call from the policy of its tool', () => {
    const router = new ToolRouter([echo, add])
    expect(router.approval('add', {})).toEqual({ policy: 'ask' })
    expect(router.approval('echo', {})).toEqual({ policy: 'auto' })
  })

  it('runs a tool and gives its result as data and as text for the model', async () => {
    const router = new ToolRouter([echo, add])
    expect(
      await router.run({ id: 'c1', name: 'echo', arguments: { text: 'hi' } }, context()),
    ).toEqual({ ok: true, value: 'hi', text: 'hi', trimmed: false, handle: null })
    expect(
      await router.run({ id: 'c2', name: 'add', arguments: { a: 1, b: 2 } }, context('c2')),
    ).toEqual({ ok: true, value: { sum: 3 }, text: '{"sum":3}', trimmed: false, handle: null })
  })

  it('gives an error for an unknown tool and for a tool that throws', async () => {
    const boom: Tool = { ...echo, name: 'boom', run: () => Promise.reject(new Error('Disk full')) }
    const router = new ToolRouter([boom])
    expect(await router.run({ id: 'c1', name: 'nope', arguments: {} }, context())).toEqual({
      ok: false,
      error: 'The tool nope does not exist.',
    })
    expect(await router.run({ id: 'c1', name: 'boom', arguments: {} }, context())).toEqual({
      ok: false,
      error: 'Disk full',
    })
  })

  it('trims a long output, keeps the full output in the store, and adds fetch_output', async () => {
    const store = new MemoryOutputStore()
    const long: Tool = { ...echo, name: 'long', run: () => 'abcdefghij'.repeat(3) }
    const router = new ToolRouter([long], { trim: { limit: 12, store } })
    expect(router.definitions().map(tool => tool.name)).toEqual([FETCH_OUTPUT_TOOL, 'long'])

    const outcome = await router.run({ id: 'c1', name: 'long', arguments: {} }, context())
    expect(outcome).toMatchObject({ ok: true, trimmed: true, handle: 'out-1' })
    if (!outcome.ok) throw new Error('expected a result')
    expect(outcome.value).toBe('abcdefghij'.repeat(3))
    expect(outcome.text).toBe(
      'abcdefghijab\n[Trimmed: this is 12 of 30 characters. To read more, call fetch_output with {"handle":"out-1","offset":12}.]',
    )
    expect(await store.get('out-1')).toBe('abcdefghij'.repeat(3))

    const next = await router.run(
      { id: 'c2', name: FETCH_OUTPUT_TOOL, arguments: { handle: 'out-1', offset: 12 } },
      context('c2'),
    )
    expect(next).toMatchObject({ ok: true, trimmed: false, handle: null })
    if (!next.ok) throw new Error('expected a result')
    expect(next.text).toBe(
      'cdefghijabcd\n[This is 12 to 24 of 30 characters. To read more, call fetch_output with {"handle":"out-1","offset":24}.]',
    )
    const last = await router.run(
      { id: 'c3', name: FETCH_OUTPUT_TOOL, arguments: { handle: 'out-1', offset: 24 } },
      context('c3'),
    )
    expect(last).toMatchObject({ ok: true, text: 'efghij' })
    expect(
      await router.run(
        { id: 'c4', name: FETCH_OUTPUT_TOOL, arguments: { handle: 'out-9' } },
        context('c4'),
      ),
    ).toEqual({ ok: false, error: 'No output has the handle out-9.' })
  })
})
