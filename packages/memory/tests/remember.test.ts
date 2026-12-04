import { describe, expect, it } from 'vitest'
import { ToolRouter } from '@foreman-ts/core'
import { HashEmbedder, InMemoryMemoryStore, rememberTool } from '@foreman-ts/memory'

const context = { toolCallId: 'c7', turnId: 't3', signal: new AbortController().signal }

describe('rememberTool', () => {
  it('writes the note in the scope of the host, with the turn in the metadata', async () => {
    const store = new InMemoryMemoryStore({ embedder: new HashEmbedder() })
    const tool = rememberTool({ store, scope: { user: 'u1' } })
    expect(tool.name).toBe('remember')
    const result = await tool.run({ text: '  The user likes green tea. ' }, context)
    expect(result).toEqual({ id: 't3:c7', saved: true })
    const hits = await store.search('green tea', { scope: { user: 'u1' } })
    expect(hits.map(hit => hit.memory)).toEqual([
      expect.objectContaining({
        id: 't3:c7',
        text: 'The user likes green tea.',
        scope: { user: 'u1' },
        metadata: { source: 'remember', turn: 't3' },
      }),
    ])
    expect(await store.search('green tea', { scope: { user: 'u2' } })).toEqual([])
  })

  it('takes the scope from a function of the call, and a name of the host', async () => {
    const store = new InMemoryMemoryStore({ embedder: new HashEmbedder() })
    const tool = rememberTool({ store, name: 'note', scope: call => ({ session: call.turnId }) })
    expect(tool.name).toBe('note')
    await tool.run({ text: 'Rex is a dog.' }, context)
    expect((await store.search('dog', { scope: { session: 't3' } })).length).toBe(1)
  })

  it('refuses an empty note and a note above the limit, through the schema check', async () => {
    const store = new InMemoryMemoryStore({ embedder: new HashEmbedder() })
    const router = new ToolRouter([rememberTool({ store, scope: {}, maxLength: 10 })])
    const call = (text: string) =>
      router.run({ id: 'c1', name: 'remember', arguments: { text } }, context)
    expect(await call('')).toMatchObject({ ok: false })
    expect(await call('x'.repeat(11))).toMatchObject({ ok: false })
    expect(await call('   ')).toEqual({ ok: false, error: 'remember needs a text.' })
  })
})
