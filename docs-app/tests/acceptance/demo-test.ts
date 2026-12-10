import { module, test } from 'qunit'
import { setupApplicationTest } from 'docs-app/tests/helpers'
import { visit } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { role } from '@harnessed-ts/core'
import { ChatHarness, ForemanHarness } from '@foreman-ts/test-support'
import { a11yAudit } from 'ember-a11y-testing/test-support'
import { demoHarness } from 'docs-app/tests/helpers/demo-harness'

module('Acceptance | the demo page', function (hooks) {
  setupApplicationTest(hooks)

  test('/demo shows the demo with no guide chrome, and passes an axe audit', async function () {
    await visit('/demo')
    const demo = demoHarness()
    await demo.mode.should.equal('replay')
    await new ChatHarness(ember()).state.should.equal('idle')
    await ForemanHarness.at(ember(), role('navigation', { name: 'Guide' })).should.be.absent()
    await a11yAudit()
  })
})
