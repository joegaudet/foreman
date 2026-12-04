// The thread is a tree of turns (ADR 0003). Edit and regenerate make a new turn with the same
// parent, so the turns with one parent are the branches at that point. The UI shows one path.

/** A turn as the tree sees it: its id and the id of its parent (null at the root). */
export interface TreeNode {
  readonly id: string
  readonly parent: string | null
}

/** The children of `parent`, in the order of `nodes`. */
function childrenOf(nodes: readonly TreeNode[], parent: string | null): string[] {
  return nodes.filter(node => node.parent === parent).map(node => node.id)
}

/**
 * The ids of the visible path, from the root. At each level, the path follows the child in
 * `chosen` (the key is the parent, null for the root). With no valid choice, it follows the
 * newest child (the last one in `nodes`).
 */
export function visiblePath(
  nodes: readonly TreeNode[],
  chosen: ReadonlyMap<string | null, string>,
): string[] {
  const path: string[] = []
  let parent: string | null = null
  for (;;) {
    const children = childrenOf(nodes, parent)
    const choice = chosen.get(parent)
    const next = choice !== undefined && children.includes(choice) ? choice : children.at(-1)
    if (next === undefined) return path
    path.push(next)
    parent = next
  }
}

/** The branch of a node: the ids of the nodes with its parent, and its index among them. */
export interface Branch {
  ids: string[]
  index: number
}

/** The branch of the node `id`, or null when no node has this id. */
export function branchOf(nodes: readonly TreeNode[], id: string): Branch | null {
  const node = nodes.find(candidate => candidate.id === id)
  if (node === undefined) return null
  const ids = childrenOf(nodes, node.parent)
  return { ids, index: ids.indexOf(id) }
}
