# Registry

The registry keeps the parts that agents use: tools, rules, skills, agents, providers, MCP
servers, hooks and liveries. Each one is a JSON:API resource of `@foreman-ts/protocol`. You
use the registry three ways: the HTTP API, the [`foreman` CLI](../cli/index.md), or code.

## In code

```ts
import { MemoryRecordStore, Registry } from '@foreman-ts/registry'

const registry = new Registry({ store: new MemoryRecordStore() })

await registry.create('tool', {
  data: { type: 'tool', attributes: { name: 'search', approval: 'auto' } },
})
await registry.create('provider', {
  data: {
    type: 'provider',
    attributes: { name: 'Claude', kind: 'anthropic', credentialRef: 'vault:anthropic' },
  },
})
const tool = await registry.findByName('tool', 'search')
```

## The checks

- The schemas of the OpenAPI document check each create and each update. A read-only or an
  unknown attribute gives a `ResourceError` with the code `invalid` and a JSON pointer.
- Each name is unique in its kind (`conflict`).
- A provider holds a credential reference (`vault:<name>`, `env:<NAME>`), never a secret. A
  raw key is refused.
- A webhook tool needs a `webhookUrl`. A stdio MCP server needs a `command`, and a Streamable
  HTTP MCP server needs a `url`.
- The livery JSON Schema checks the `document` of a livery.
- Each related resource must exist.
- A skill gets version 1, and a new version on each change.

`putSkill(skill)` registers a skill of `@foreman-ts/skills`. `skills()` gives the enabled
skills. The registry keeps `name`, `description`, `body`, `tools`, `triggers` and `pinned`; the
other fields of a skill stay in a skill store.

## The store

`RecordStore` has `list`, `get`, `put` and `delete`. `MemoryRecordStore` keeps the records in
memory. The Node server uses one store for the registry and for the sessions, turns and
messages. The Rails engine and the FastAPI package keep each resource in one table,
`foreman_records` (ADR 0051).

## Over HTTP

Each resource has a collection path and an item path under `/foreman`:
`GET /foreman/tools`, `POST /foreman/tools`, `GET /foreman/tools/{id}`, `PATCH` and `DELETE`.
`GET /foreman/agents/{id}/tools` gives the related resources of a relationship: the
`links.related` of each relationship in an answer.
Registry writes have a stricter rate limit. See [the protocol](../servers/protocol.md).
