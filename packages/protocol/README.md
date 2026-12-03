# @foreman-ts/protocol

The contracts of Foreman. No runtime dependency.

- The session events that go over Dovetail, and `parseEvent`, the trust boundary.
- The contract of the session, turn and tool-call machines: states, events and arguments.
- The JSON:API resources (`RESOURCES`, `SessionResource` and the others), the error codes and
  `errorDocument`.
- `openapiDocument()`, the OpenAPI 3.1 document of the HTTP API.
- The skill and livery JSON Schemas.
- Version negotiation: `negotiateVersion` and the `Foreman-Version` header.
- The provider stream contract (`ProviderRequest`, `ProviderChunk`).

`json/` has JSON copies of the OpenAPI document and the schemas, for Ruby, Python and other
tools. After a change, run `pnpm --filter @foreman-ts/protocol build` and
`pnpm --filter @foreman-ts/protocol json`. A unit test fails when a copy is not current.

```ts
import { parseEvent } from '@foreman-ts/protocol'

const result = parseEvent(message, { from: 'server' })
if (result.ok) handle(result.event)
else console.warn(result.error.path, result.error.message)
```

The protocol is in [docs/protocol.md](../../docs/protocol.md).
