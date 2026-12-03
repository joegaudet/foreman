# @foreman-ts/test-support

Harnesses and fakes for Foreman tests.

- `ForemanHarness`: the base of the Foreman harnesses. It extends `ComponentHarness` from
  `@harnessed-ts/core` and reads the machine state (`data-state`) and the text of its host.
  Each component harness extends it with its own host.
- `FakeProvider`: a provider that streams answers from a script, with no network and no key.

```ts
import { FakeProvider } from '@foreman-ts/test-support'

const provider = new FakeProvider([
  FakeProvider.toolCall('search', { q: 'Halifax' }),
  FakeProvider.text('It is 4 degrees in Halifax.'),
])
```

```ts
@Harness({ host: testId('turn') })
class TurnHarness extends ForemanHarness {}

await new TurnHarness(ember()).state.should.equal('streaming')
```

Later waves add `ScriptedAgent`, the recorded streams, fake audio, the Dovetail fakes and the
harness of each component.
