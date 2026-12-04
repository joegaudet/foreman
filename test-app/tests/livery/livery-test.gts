import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { Launcher, Livery } from '@foreman-ts/ember'
import { ForemanHarness, LauncherHarness, LiveryHarness } from '@foreman-ts/test-support'
import { exampleLiveries } from '@foreman-ts/livery'

const read = (id: string) => ForemanHarness.at(ember(), testId(id))
const greenhouse = exampleLiveries['side-panel']

module('Livery | Livery', function (hooks) {
  setupRenderingTest(hooks)

  test('it applies the tokens of a livery for light and for dark', async function () {
    await render(
      <template>
        <Livery @livery={{greenhouse}}>Hello</Livery>
      </template>,
    )
    const h = new LiveryHarness(ember())
    await h.name.should.equal('greenhouse')
    await h.text.should.equal('Hello')
    await h.css.should.contain('--primary: #3f6212;')
    await h.css.should.contain('--primary: #a3e635;')
    await h.css.should.contain('--radius: 0.625rem;')
    await h.css.should.contain('color-scheme: dark;')
  })

  test('it gives its style element the nonce of a strict CSP', async function () {
    await render(<template><Livery @nonce="r4nd0m" /></template>)
    const h = new LiveryHarness(ember())
    await h.styleNonce.should.equal('r4nd0m')
  })

  test('it uses the default livery when it gets none', async function () {
    await render(<template><Livery /></template>)
    const h = new LiveryHarness(ember())
    await h.name.should.equal('foreman')
    await h.css.should.contain('--background: #f8fafc;')
  })

  test('it reads a livery from JSON text', async function () {
    const json = JSON.stringify({ ...greenhouse, name: 'from-json' })
    await render(<template><Livery @livery={{json}} /></template>)
    await new LiveryHarness(ember()).name.should.equal('from-json')
  })

  test('it yields the persona of the agent and sets its accent', async function () {
    await render(
      <template>
        <Livery @livery={{greenhouse}} @agent="botanist" as |l|>
          <p data-test-persona>{{l.persona.name}} {{l.persona.initials}} {{l.persona.indicator}}</p>
          {{#let (l.personaFor "gardener") as |gardener|}}
            <p data-test-other>{{gardener.name}}</p>
          {{/let}}
          <p data-test-count>{{l.personas.length}}</p>
        </Livery>
      </template>,
    )
    await read('persona').text.should.equal('Doctor Moss DM ring')
    await read('count').text.should.equal('2')
    await read('other').text.should.equal('Fern')
    const h = new LiveryHarness(ember())
    await h.css.should.contain('--foreman-accent: #4d7c0f;')
    await h.css.should.contain('--foreman-indicator-color: #4d7c0f;')
    await h.css.should.contain('--foreman-indicator-track: var(--muted);')
  })

  test('with no agent it yields the first persona of the livery', async function () {
    await render(
      <template>
        <Livery @livery={{greenhouse}} as |l|>
          <p data-test-persona>{{l.persona.name}} {{l.persona.greeting}}</p>
        </Livery>
      </template>,
    )
    await read('persona').text.should.equal('Fern Hello. Ask me about your plants.')
  })

  test('it yields the launcher options, for a Launcher in its block', async function () {
    await render(
      <template>
        <Livery @livery={{greenhouse}} as |l|>
          <Launcher @options={{l.launcher}}>Content</Launcher>
        </Livery>
      </template>,
    )
    const launcher = new LauncherHarness(ember())
    await launcher.mode.should.equal('side-panel')
    await launcher.triggerLabel.should.equal('Greenhouse help')
  })
})
