# Memory

`@foreman-ts/memory` gives an agent retrieval memory: short notes from earlier conversations.
The agent recalls them, so that the history in the prompt can stay short.

## The stores

A memory has a text and a scope: a session, a user and an agent. A store on vectors needs an
`Embedder` (`dimensions` and `embed(texts)`). Give the embedder of your model provider.
`HashEmbedder` hashes words, with no model; use it only in tests.

```ts
import pg from 'pg'
import { HashEmbedder, InMemoryMemoryStore, pgvectorMemoryStore } from '@foreman-ts/memory'

const memory = new InMemoryMemoryStore({ embedder: new HashEmbedder() })

const postgres = await pgvectorMemoryStore({
  client: new pg.Pool({ connectionString }),
  embedder: myEmbedder,
})
await postgres.add([{ text: 'The user likes green tea.', scope: { user: 'u1' } }])
const hits = await postgres.search('Which tea?', { scope: { user: 'u1' }, limit: 3 })
await postgres.clear({ user: 'u1' })
```

The pgvector store makes its table (`foreman_memories`) and an HNSW index when they do not
exist. `memoryTableSql(...)` gives the SQL for a migration tool. The gate tests it on PGlite
with a SQL stand-in for the `vector` extension; it did not run on real pgvector in the gate
(`pnpm test:live:memory` does that).

`scribeMemoryStore` (`@foreman-ts/memory/scribe`) uses a Scribe client. Scribe is not on npm,
so the shape of its client is a guess (ADR 0073).

## In the agent loop

```ts
import { LoopAgent } from '@foreman-ts/core'
import { recallTool, withMemory } from '@foreman-ts/memory'

const agent = withMemory(new LoopAgent({ ...config, tools: [recallTool({ store, scope })] }), {
  store,
  scope: { user: 'u1', agent: 'helper' },
  limit: 5,
})
```

- `withMemory` searches the memory with the last user message before each turn, and puts the
  hits first in that message. After a turn that ends in `done`, it writes the messages into
  memory (`write: false` stops this).
- `recallTool` lets the model search the memory. The host sets the scope; the model cannot
  change it.

The memories go in the last user message, not in the system prompt, to keep the cache prefix
stable (ADR 0072). The section marks the memories as data, not instructions.

## Not done

There is no `remember` tool, no embedding API in the providers, and the Node server does not use
memory by default: a host wraps its agents with `withMemory`.
