import { describe, expect, it } from 'vitest'
import { branchOf, visiblePath } from '../../src/chat/tree.ts'

// A thread: u1 -> a1, and an edit of u1 (u1b) at the root. a1 has a regenerated twin a1b.
const nodes = [
  { id: 'u1', parent: null },
  { id: 'a1', parent: 'u1' },
  { id: 'a1b', parent: 'u1' },
  { id: 'u1b', parent: null },
  { id: 'a2', parent: 'u1b' },
]

describe('visiblePath', () => {
  it('follows the newest child at each level when no branch is chosen', () => {
    expect(visiblePath(nodes, new Map())).toEqual(['u1b', 'a2'])
  })

  it('follows the chosen child at each level', () => {
    const chosen = new Map<string | null, string>([
      [null, 'u1'],
      ['u1', 'a1'],
    ])
    expect(visiblePath(nodes, chosen)).toEqual(['u1', 'a1'])
  })

  it('ignores a choice that is not a child of its parent', () => {
    expect(visiblePath(nodes, new Map([[null, 'a2']]))).toEqual(['u1b', 'a2'])
  })

  it('gives an empty path for no nodes', () => {
    expect(visiblePath([], new Map())).toEqual([])
  })
})

describe('branchOf', () => {
  it('gives the siblings of a node, and its position among them', () => {
    expect(branchOf(nodes, 'a1b')).toEqual({ ids: ['a1', 'a1b'], index: 1 })
    expect(branchOf(nodes, 'u1')).toEqual({ ids: ['u1', 'u1b'], index: 0 })
    expect(branchOf(nodes, 'a2')).toEqual({ ids: ['a2'], index: 0 })
  })

  it('gives null for an unknown node', () => {
    expect(branchOf(nodes, 'x')).toBeNull()
  })
})
