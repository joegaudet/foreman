// The memory store contract suite (ADR 0070). It does not depend on a test runner: each case is
// a name and an async function that throws on a failure. With Vitest:
//
//   for (const c of memoryStoreContract({ create })) it(c.name, c.run)
//
// The cases expect a store that ranks texts by their words, as `HashEmbedder` does. A store on
// a real embedding model ranks the same texts in the same order.
import type { MemoryHit, MemoryInput, MemoryStore } from './types'

export interface MemoryContractOptions {
  /** Makes a new, empty store. */
  create(): Promise<MemoryStore>
  /** Closes a store after a case. */
  dispose?(store: MemoryStore): Promise<void>
}

export interface MemoryContractCase {
  name: string
  run(): Promise<void>
}

/** The memories of the suite. */
export const CONTRACT_MEMORIES = {
  tea: {
    id: 'm-tea',
    text: 'The user likes green tea in the morning.',
    scope: { session: 's1', user: 'u1', agent: 'a1' },
    metadata: { role: 'user', turn: 't1' },
  },
  dog: {
    id: 'm-dog',
    text: 'The user has a dog with the name Rex.',
    scope: { session: 's2', user: 'u1' },
  },
  deploy: {
    id: 'm-deploy',
    text: 'Deploy the app with the blue button.',
    scope: { user: 'u2', agent: 'a2' },
  },
} satisfies Record<string, MemoryInput>

const ALL = [CONTRACT_MEMORIES.tea, CONTRACT_MEMORIES.dog, CONTRACT_MEMORIES.deploy]

function fail(message: string): never {
  throw new Error(`Memory contract: ${message}`)
}

/** JSON with the keys of each object in order: a store can change the order of the keys. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    typeof inner === 'object' && inner !== null && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)))
      : inner,
  )
}

function equal(actual: unknown, expected: unknown, what: string) {
  const a = canonical(actual)
  const e = canonical(expected)
  if (a !== e) fail(`${what}: expected ${e}, got ${a}`)
}

async function rejects(action: () => Promise<unknown>, errorName: string, what: string) {
  try {
    await action()
  } catch (error) {
    if (error instanceof Error && error.name === errorName) return
    fail(`${what}: expected ${errorName}, got ${String(error)}`)
  }
  fail(`${what}: expected ${errorName}, but it did not throw`)
}

const ids = (hits: readonly MemoryHit[]) => hits.map(hit => hit.memory.id)

function ordered(hits: readonly MemoryHit[], what: string) {
  for (let i = 1; i < hits.length; i++)
    if (hits[i].score > hits[i - 1].score) fail(`${what}: the scores are not in order`)
}

export function memoryStoreContract(options: MemoryContractOptions): MemoryContractCase[] {
  const cases: MemoryContractCase[] = []
  const add = (name: string, run: (store: MemoryStore) => Promise<void>) =>
    cases.push({
      name,
      async run() {
        const store = await options.create()
        try {
          await run(store)
        } finally {
          await options.dispose?.(store)
        }
      },
    })

  add('add gives each memory with an id, the text, the scope, the metadata and a time', async s => {
    const [given, made] = await s.add([CONTRACT_MEMORIES.tea, { text: 'A memory with no id.' }])
    equal(given.id, 'm-tea', 'the given id')
    equal(given.text, CONTRACT_MEMORIES.tea.text, 'the text')
    equal(given.scope, CONTRACT_MEMORIES.tea.scope, 'the scope')
    equal(given.metadata, CONTRACT_MEMORIES.tea.metadata, 'the metadata')
    if (Number.isNaN(Date.parse(given.createdAt)))
      fail(`createdAt is not a time: ${given.createdAt}`)
    if (typeof made.id !== 'string' || made.id === '') fail('a memory with no id gets no id')
    if (made.id === given.id) fail('two memories have the same id')
    equal(made.scope, {}, 'the scope of a memory with no scope')
    equal(made.metadata, {}, 'the metadata of a memory with no metadata')
  })

  add('add of an empty list gives an empty list', async s => {
    equal(await s.add([]), [], 'the result')
  })

  add('add refuses a blank text', async s => {
    await rejects(() => s.add([{ text: '  ' }]), 'TypeError', 'a blank text')
  })

  add('a memory with the id of an existing memory replaces it', async s => {
    await s.add(ALL)
    await s.add([{ id: 'm-dog', text: 'The user has a cat with the name Tom.', scope: {} }])
    const hits = await s.search('the cat Tom', { limit: 10 })
    equal(hits.length, 3, 'the number of memories')
    equal(hits[0].memory.id, 'm-dog', 'the first hit')
    equal(hits[0].memory.text, 'The user has a cat with the name Tom.', 'the new text')
    equal(hits[0].memory.scope, {}, 'the new scope')
  })

  add('search gives the most similar memory first, with the scores in order', async s => {
    await s.add(ALL)
    const tea = await s.search('What tea does the user like?', { limit: 10 })
    equal(tea[0]?.memory.id, 'm-tea', 'the first hit for tea')
    ordered(tea, 'tea')
    const deploy = await s.search('Which button deploys the app?', { limit: 10 })
    equal(deploy[0]?.memory.id, 'm-deploy', 'the first hit for deploy')
    ordered(deploy, 'deploy')
    equal(deploy[0].memory.text, CONTRACT_MEMORIES.deploy.text, 'the text of a hit')
    equal(deploy[0].memory.scope, CONTRACT_MEMORIES.deploy.scope, 'the scope of a hit')
  })

  add('search keeps the limit', async s => {
    await s.add(ALL)
    equal((await s.search('the user', { limit: 1 })).length, 1, 'limit 1')
    equal((await s.search('the user', { limit: 2 })).length, 2, 'limit 2')
    if ((await s.search('the user')).length > 5) fail('the default limit is more than 5')
  })

  add('search refuses a limit that is not a positive whole number', async s => {
    await rejects(() => s.search('tea', { limit: 0 }), 'RangeError', 'limit 0')
    await rejects(() => s.search('tea', { limit: 1.5 }), 'RangeError', 'limit 1.5')
  })

  add('search with minScore gives only the hits with that score or more', async s => {
    await s.add(ALL)
    const all = await s.search('green tea in the morning', { limit: 10 })
    const top = all[0].score
    const best = await s.search('green tea in the morning', { limit: 10, minScore: top })
    equal(ids(best), ['m-tea'], 'the hits at the top score')
    for (const hit of await s.search('tea', { limit: 10, minScore: all[1].score }))
      if (hit.score < all[1].score) fail('a hit has a score below minScore')
  })

  add('search with a scope finds only the memories of that scope', async s => {
    await s.add(ALL)
    const user = await s.search('the user', { limit: 10, scope: { user: 'u1' } })
    equal(ids(user).sort(), ['m-dog', 'm-tea'], 'user u1')
    const session = await s.search('the user', { limit: 10, scope: { session: 's2' } })
    equal(ids(session), ['m-dog'], 'session s2')
    const agent = await s.search('the user', { limit: 10, scope: { agent: 'a2' } })
    equal(ids(agent), ['m-deploy'], 'agent a2')
    const both = await s.search('the user', { limit: 10, scope: { user: 'u1', agent: 'a1' } })
    equal(ids(both), ['m-tea'], 'user u1 and agent a1')
    const none = await s.search('the user', { limit: 10, scope: { user: 'u3' } })
    equal(ids(none), [], 'user u3')
  })

  add('search of an empty store or of a blank query gives no hits', async s => {
    equal(await s.search('tea'), [], 'an empty store')
    await s.add(ALL)
    equal(await s.search('   '), [], 'a blank query')
  })

  add('delete removes one memory, and gives false for an unknown id', async s => {
    await s.add(ALL)
    equal(await s.delete('m-tea'), true, 'delete m-tea')
    equal(await s.delete('m-tea'), false, 'delete m-tea again')
    equal(await s.delete('m-none'), false, 'delete an unknown id')
    const hits = await s.search('green tea', { limit: 10 })
    equal(ids(hits).sort(), ['m-deploy', 'm-dog'], 'the memories after the delete')
  })

  add('clear deletes only the memories of the scope', async s => {
    await s.add(ALL)
    equal(await s.clear({ user: 'u1' }), 2, 'the number of deleted memories')
    equal(ids(await s.search('the user', { limit: 10 })), ['m-deploy'], 'the memories after')
    equal(await s.clear({ session: 's9' }), 0, 'clear of an empty scope')
  })

  add('clear refuses a scope with no field', async s => {
    await s.add(ALL)
    await rejects(() => s.clear({}), 'TypeError', 'clear of all memories')
    equal((await s.search('the user', { limit: 10 })).length, 3, 'the memories after')
  })

  add('the text and the metadata keep Unicode and nested values', async s => {
    const metadata = { note: 'Gruß, café, 日本語 ✓', tags: ['a', 'b'], nested: { n: 1, ok: true } }
    await s.add([{ id: 'm-u', text: 'Gruß aus Köln, café 日本語 ✓', metadata }])
    const [hit] = await s.search('café Köln')
    equal(hit?.memory.text, 'Gruß aus Köln, café 日本語 ✓', 'the text')
    equal(hit?.memory.metadata, metadata, 'the metadata')
  })

  return cases
}
