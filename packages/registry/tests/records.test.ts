import { describe, expect, it } from 'vitest'
import { MemoryRecordStore } from '../src/index.ts'
import type { RecordOf } from '../src/index.ts'

const rule: RecordOf<'rule'> = {
  type: 'rule',
  id: 'r1',
  attributes: { name: 'tabs', body: 'Use tabs.', triggers: [] },
  relationships: {},
}

describe('MemoryRecordStore', () => {
  it('keeps, gives, lists and deletes records', async () => {
    const store = new MemoryRecordStore()
    await store.put(rule)
    expect(await store.get('rule', 'r1')).toEqual(rule)
    expect(await store.get('tool', 'r1')).toBeNull()
    expect(await store.list('rule')).toEqual([rule])
    expect(await store.delete('rule', 'r1')).toBe(true)
    expect(await store.delete('rule', 'r1')).toBe(false)
    expect(await store.list('rule')).toEqual([])
  })

  it('gives copies, so a caller cannot change the store', async () => {
    const store = new MemoryRecordStore()
    await store.put(rule)
    const copy = await store.get('rule', 'r1')
    if (copy === null) throw new Error('no record')
    copy.attributes.name = 'changed'
    expect((await store.get('rule', 'r1'))?.attributes.name).toBe('tabs')
  })
})
