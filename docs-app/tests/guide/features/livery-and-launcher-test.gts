// The samples of features/livery-and-launcher.md, run as tests (ADR 0181).
import { module, test } from 'qunit'
import '@harnessed-ts/should/register'
import { render, settled } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Chat, ChatSession, Launcher, Livery } from '@foreman-ts/ember'
import { parseLivery, toLivery } from '@foreman-ts/livery'
import { FakeChatConnection, LauncherHarness, LiveryHarness } from '@foreman-ts/test-support'
import { setupRenderingTest } from 'docs-app/tests/helpers'
import { value } from 'docs-app/tests/helpers/values'

/** The YAML livery of the page. */
const text = `
name: harbor
tokens:
  light: { primary: '#0f766e', primaryForeground: '#ffffff' }
  dark: { primary: '#2dd4bf', primaryForeground: '#042f2e' }
  radius: large
  density: comfortable
personas:
  - agent: concierge
    name: Harbor Desk
    accent: '#0d9488'
    greeting: Welcome aboard. What can I help you find?
    voice: alloy
    indicator: orb
launcher: { mode: bubble, header: Harbor Desk }
`

module('Guide | features | livery and launcher', function (hooks) {
  setupRenderingTest(hooks)

  test('a YAML livery is checked and read', async function () {
    const result = parseLivery(text) // YAML or JSON
    if (!result.ok) console.log(result.issues) // [{ path: '/launcher/mode', message: '…' }]
    const livery = toLivery(text) // throws InvalidLiveryError
    await value(() => result.ok).read.should.true()
    await value(() => livery.personas?.[0]?.name).read.should.equal('Harbor Desk')
    await value(() => parseLivery('launcher: { mode: popup }').ok).read.should.false()
  })

  test('the livery and the launcher apply it, with a nonce', async function () {
    const livery = toLivery(text)
    const fake = new FakeChatConnection({ session: 's1', settle: settled })
    const user = { id: 'ana', name: 'Ana' }
    const session = new ChatSession({ id: 's1', user, connection: fake }).start()
    const nonce = 'r4nd0m'

    const Branded = <template>
      <Livery @livery={{livery}} @agent='concierge' @nonce={{nonce}} as |l|>
        <Launcher @options={{l.launcher}} @nonce={{nonce}}>
          <Chat @session={{session}} />
        </Launcher>
      </Livery>
    </template>

    await render(Branded)
    const launcher = new LauncherHarness(ember())
    await new LiveryHarness(ember()).name.should.equal('harbor')
    await new LiveryHarness(ember()).styleNonce.should.equal('r4nd0m')
    await launcher.mode.should.equal('bubble')
    await launcher.styleNonce.should.equal('r4nd0m')
  })
})
