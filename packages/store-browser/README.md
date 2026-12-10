# @foreman-ts/store-browser

Foreman skill stores for the browser (ADR 0007, ADR 0024). Both keep versions and pass the
store contract suite of `@foreman-ts/skills/contract`.

```ts
import { indexedDbSkillStore, memorySkillStore } from '@foreman-ts/store-browser'

const store = await indexedDbSkillStore({ database: 'foreman-skills' })
await store.put({ name: 'house-style', description: 'Our style.', body: 'Write short sentences.' })
await store.list() // [{ name: 'house-style', description: 'Our style.', version: 1, updatedAt }]
await store.versions('house-style') // [{ version: 1, updatedAt }]
store.close()

const memory = memorySkillStore([{ name: 'a', description: 'A.', body: '' }])
```

- `indexedDbSkillStore` uses `idb` and the global `indexedDB`. The database has two object
  stores: `versions` (each version, by name and version) and `current` (the current version
  of each skill). A delete removes the skill from `current` and keeps its versions.
- `memorySkillStore` keeps everything in memory. It gives copies, so a change to a result
  does not change the store.

The tests use `fake-indexeddb`.
