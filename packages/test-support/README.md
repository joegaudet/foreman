# @foreman-ts/test-support

Harnesses and fakes for Foreman tests.

- `ForemanHarness`: the base of the Foreman harnesses. It extends `ComponentHarness` from
  `@harnessed-ts/core` and reads the machine state (`data-state`) and the text of its host.
  Each component harness extends it with its own host.
- `FakeProvider`: a provider that streams answers from a script, with no network and no key.
- `RecordedFetch`: a `fetch` that answers from recorded streams (SSE, NDJSON or JSON bytes) in
  small pieces, and records each request. The provider packages use it with the files in their
  `recordings/` folders.

```ts
import { FakeProvider } from '@foreman-ts/test-support'

const provider = new FakeProvider([
  FakeProvider.toolCall('search', { q: 'Halifax' }),
  FakeProvider.text('It is 4 degrees in Halifax.'),
])
```

```ts
import { readFileSync } from 'node:fs'
import { RecordedFetch } from '@foreman-ts/test-support'

const recorded = new RecordedFetch([{ body: readFileSync('recordings/text.sse', 'utf8') }])
const provider = new AnthropicProvider({ apiKey: 'test', fetch: recorded.fetch })
```

```ts
@Harness({ host: testId('turn') })
class TurnHarness extends ForemanHarness {}

await new TurnHarness(ember()).state.should.equal('streaming')
```

For the agent adapters (M7): `heldResponse` and `heldStream` give recorded bytes, then stay open
until the signal aborts (the `cancel` scenario of the agent contract suite). `sseOf` writes SSE
text from JSON events.

`ScriptedAgent` and the agent contract suite are in `@foreman-ts/core/contract` (ADR 0041),
because this package cannot depend on `@foreman-ts/core`.
