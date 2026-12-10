// ForemanHarness, the base of the Foreman harnesses, in a real browser. The Vitest tests of
// @foreman-ts/test-support run it on jsdom. This test runs the built package in Chrome.
import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { ForemanHarness } from '@foreman-ts/test-support'

module('Test support | ForemanHarness', function (hooks) {
  setupRenderingTest(hooks)

  test('reads the machine state and the text of a host', async function () {
    await render(
      <template>
        <article data-test-turn data-state="streaming">Hello there</article>
      </template>,
    )
    const turn = ForemanHarness.at(ember(), testId('turn'))
    await turn.state.should.equal('streaming')
    await turn.text.should.equal('Hello there')
  })
})
