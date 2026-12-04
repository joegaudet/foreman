# @foreman-ts/registry

The registry of Foreman (ADR 0008): tools, rules, skills, agents, providers, MCP servers, hooks
and liveries. Each one is a JSON:API resource of `@foreman-ts/protocol`.

```ts
import { MemoryRecordStore, Registry } from '@foreman-ts/registry'

const registry = new Registry({ store: new MemoryRecordStore() })

const tool = await registry.create('tool', {
  data: { type: 'tool', attributes: { name: 'search', approval: 'auto' } },
})
await registry.create('provider', {
  data: {
    type: 'provider',
    attributes: { name: 'Claude', kind: 'anthropic', credentialRef: 'vault:anthropic' },
  },
})
await registry.findByName('tool', 'search') // the tool
```

## The checks

- The schemas of the OpenAPI document check each create and each update. A read-only or an
  unknown attribute gets a `ResourceError` with the code `invalid` and a JSON pointer.
- A create body can leave out an attribute that has a default (for example `approval: 'ask'`).
- Each name is unique in its kind (`conflict`).
- A provider holds a credential reference (`vault:<name>`, `env:<NAME>`), never a secret. A
  value with no scheme, as a raw key, is refused (ADR 0025).
- A webhook tool needs a `webhookUrl`. A stdio MCP server needs a `command`, and a Streamable
  HTTP MCP server needs a `url`.
- The livery JSON Schema checks the `document` of a livery.
- Each related resource must exist.
- A skill gets version 1, and a new version on each change. `importSkill(frontmatter, body)`
  registers a `SKILL.md` file. The skill JSON Schema checks the frontmatter.

`ResourceError#toDocument()` gives the JSON:API error document of the error.

## The store

`RecordStore` is the interface of the backing store: `list`, `get`, `put` and `delete`.
`MemoryRecordStore` keeps the records in memory. Each method gives copies.

## The resource service

`Resources` does the same checks for each resource type of the protocol, also sessions, turns
and messages. The Node server uses `registry.resources` for all the resources, on one store.
`insert` and `patch` are for the server: they can set the read-only attributes. `onChange`
tells a listener about each create, update and delete.
