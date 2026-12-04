# 0025: The registry and the resource service

Status: accepted, 2026-12-04. Milestone M3.

## Context

The registry (ADR 0008) and the Node server keep JSON:API resources. The plan does not say how
they check a write, which attributes a create can leave out, or how a provider holds a
credential reference.

## Decision

- **One resource service.** `Resources` in `@foreman-ts/registry` does create, read, update
  and delete for each resource type of the protocol, on one `RecordStore`. The registry adds
  its rules to it. The server uses the same service for sessions, turns and messages.
- **A pluggable store.** `RecordStore` has `list`, `get`, `put` and `delete`.
  `MemoryRecordStore` is the memory store. A SQL store can come with M10 or later.
- **The checks come from the OpenAPI document.** Ajv checks the body against the
  `<Type>Write` schema and the full attributes against the `<Type>Attributes` schema. A
  read-only or an unknown attribute gets 422 with its pointer. The type of the body must be
  the type of the path (409). A read-only relationship gets 422.
- **Defaults.** A create can leave out a writable attribute that has a default. For example,
  a tool gets `execution: 'server'` and `approval: 'ask'`. Only the server sets the read-only
  attributes.
- **Registry rules.** Each name is unique in its kind (409). A webhook tool needs a
  `webhookUrl`. A stdio MCP server needs a `command`, and a Streamable HTTP one needs a `url`.
  The livery JSON Schema checks the `document` of a livery. Each related resource must exist.
  A skill gets version 1 and a new version on each change.
- **Credential references.** A `credentialRef` has a scheme and a name:
  `^[a-z][a-z0-9-]*:[A-Za-z0-9_./-]{1,200}$`, as `vault:anthropic` or `env:OPENAI_API_KEY`. A
  raw key has no scheme, so the registry refuses it. The vault resolves `vault:` and `env:`.
- **Skills.** `putSkill(skill)` takes a skill of `@foreman-ts/skills`, which owns the skill
  model and its checks. The resource keeps the fields that the skill resource has (the same
  fields as the HTTP skill store of `@foreman-ts/store-http`). `skills()` and `skillOf` give
  skills of the model back. The Node server serves the HTTP skill store, and a test checks it.

## Consequences

A change to a resource starts in `@foreman-ts/protocol`, and the checks follow it. A server in
another language must give the same defaults and rules; the conformance cases check the
defaults that the cases use.
