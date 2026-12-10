import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { ember } from '@harnessed-ts/ember'
import { Presence } from '@foreman-ts/ember'
import { PresenceHarness } from '@foreman-ts/test-support'
import { setupSession } from './setup.ts'
import type { Setup } from './setup.ts'

module('Chat | Presence', function (hooks) {
  setupRenderingTest(hooks)
  let s: Setup
  hooks.beforeEach(function () {
    s = setupSession()
  })
  hooks.afterEach(function () {
    s.session.stop()
  })

  test('shows the members of the session and who holds the turn', async function () {
    const session = s.session
    await render(<template><Presence @session={{session}} /></template>)
    const presence = new PresenceHarness(ember())
    await presence.members.should.eql([])
    await s.fake.emit({
      type: 'presence',
      members: [
        { id: 'ana', kind: 'user', name: 'Ana' },
        { id: 'ben', kind: 'user', name: 'Ben' },
        { id: 'planner', kind: 'agent' },
      ],
      holder: null,
    })
    await presence.members.should.eql(['Ana', 'Ben', 'Ada the planner'])
    await presence.holder.should.equal('')
    await s.fake.session$('claim', 'ben')
    await presence.holder.should.equal('Ben')
    await presence.state.should.equal('userTurn')
  })
})
