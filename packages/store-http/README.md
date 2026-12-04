# @foreman-ts/store-http

Foreman skill stores on a JSON:API registry and on npm packages (ADR 0007, ADR 0024). Both
pass the store contract suite of `@foreman-ts/skills/contract`.

## The registry store

The store uses the `skill` resources of the Foreman HTTP API (`/foreman/skills`, see
`docs/protocol.md`). It needs only a `fetch` function, so it runs on a server and in a
browser.

```ts
import { httpSkillStore } from '@foreman-ts/store-http'

const store = httpSkillStore({
  baseUrl: 'https://app.example.com/api',
  headers: async () => ({ authorization: `Bearer ${await token()}` }),
  fetch, // optional: the default is the global fetch
})
const { version, lost } = await store.put(skill) // lost: ['license', 'files', ...]
```

- The skill resource holds `name`, `description`, `body`, `tools`, `triggers` and `pinned`
  (`HTTP_SKILL_FIELDS`). `put` sends these fields and gives the names of the other fields in
  `lost`.
- The server sets `version`. A `put` with the same content sends no request.
- The API has no list of versions, so the store has no `versions`. `get(name, { version })`
  gives the skill only when it is the current version.
- The store finds a skill by its name in the list of skills, and follows `links.next`.
- `updatedAt` comes from `meta.updatedAt` of the resource, or else from the `Date` header.
- An error answer throws `SkillStoreError` with the status and the error titles.

## The npm store (Node only)

```ts
import { npmSkillStore } from '@foreman-ts/store-http/npm'

const store = npmSkillStore({ dir: process.cwd() })
await store.list()
await store.sources() // [{ skill, package, version, path }]
```

A package gives skills with a `foreman.skills` field in its `package.json`: a folder, or a
list of folders, that holds skill folders in the Agent Skills format.

```json
{ "name": "@acme/skills", "foreman": { "skills": "skills" } }
```

The store reads the dependencies, the dev dependencies and the optional dependencies of the
project (or the `packages` of the options) from `node_modules`. It is read-only. Each skill has
version 1. It refuses two packages with the same skill name, a skills folder outside its
package, and a dependency that is not installed (a dev or optional dependency that is not
installed is left out).
