import { module, test } from 'qunit'
import { setupRenderingTest } from 'ember-qunit'
import { render } from '@ember/test-helpers'
import { on } from '@ember/modifier'
import { role, testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { Button } from '@ember-joinery/ember'
import { Launcher } from '@foreman-ts/ember'
import { ForemanHarness, LauncherHarness } from '@foreman-ts/test-support'
import type { LauncherOptions } from '@foreman-ts/livery'
import FocusProbe from './focus-probe.gts'

const focus = () => ForemanHarness.at(ember(), testId('focus'))

module('Livery | Launcher', function (hooks) {
  setupRenderingTest(hooks)

  test('a bubble starts closed, and its trigger opens and closes the panel', async function () {
    await render(
      <template>
        <Launcher @mode="bubble" @header="Harbor Desk">Chat goes here</Launcher>
      </template>,
    )
    const h = new LauncherHarness(ember())
    await h.state.should.equal('closed')
    await h.mode.should.equal('bubble')
    await h.triggerLabel.should.equal('Harbor Desk')
    await h.isExpanded.should.equal(false)
    await h.isPanelVisible.should.equal(false)

    await h.toggle()
    await h.state.should.equal('open')
    await h.isExpanded.should.equal(true)
    await h.isPanelVisible.should.equal(true)
    await h.title.should.equal('Harbor Desk')
    await h.content.should.equal('Chat goes here')

    await h.toggle()
    await h.state.should.equal('closed')
    await h.isPanelVisible.should.equal(false)
  })

  test('it gives its style element the nonce of a strict CSP', async function () {
    await render(
      <template>
        <Launcher @mode="inline" @nonce="r4nd0m">Chat</Launcher>
      </template>,
    )
    await new LauncherHarness(ember()).styleNonce.should.equal('r4nd0m')
  })

  test('the close button closes the panel', async function () {
    await render(<template><Launcher @mode="side-panel" @header="Help" /></template>)
    const h = new LauncherHarness(ember())
    await h.mode.should.equal('side-panel')
    await h.toggle()
    await h.state.should.equal('open')
    await h.close()
    await h.state.should.equal('closed')
  })

  test('opening moves the focus into the panel, and Escape gives it back to the trigger', async function () {
    await render(
      <template>
        <FocusProbe><Launcher @header="Harbor Desk" /></FocusProbe>
      </template>,
    )
    const h = new LauncherHarness(ember())
    await h.toggle()
    await focus().text.should.equal('dialog')
    await h.pressEscape()
    await h.state.should.equal('closed')
    await focus().text.should.equal('button Harbor Desk')
  })

  test('closing with the close button gives the focus back to the trigger', async function () {
    await render(
      <template>
        <FocusProbe><Launcher @header="Harbor Desk" /></FocusProbe>
      </template>,
    )
    const h = new LauncherHarness(ember())
    await h.toggle()
    await h.close()
    await focus().text.should.equal('button Harbor Desk')
  })

  test('opening focuses an element of the content that has autofocus', async function () {
    await render(
      <template>
        <FocusProbe>
          <Launcher @header="Chat">
            <input aria-label="Message" autofocus />
          </Launcher>
        </FocusProbe>
      </template>,
    )
    const h = new LauncherHarness(ember())
    await h.toggle()
    await focus().text.should.equal('input Message')
  })

  test('a full page and an inline launcher always show their panel', async function () {
    await render(
      <template>
        <Launcher @mode="full-page" @header="Console">Full</Launcher>
      </template>,
    )
    const page = new LauncherHarness(ember())
    await page.state.should.equal('embedded')
    await page.hasTrigger.should.equal(false)
    await page.hasCloseButton.should.equal(false)
    await page.isPanelVisible.should.equal(true)
    await page.content.should.equal('Full')

    await render(
      <template>
        <Launcher @mode="inline" @header="Editor">Inline</Launcher>
      </template>,
    )
    const inline = new LauncherHarness(ember())
    await inline.state.should.equal('embedded')
    await inline.mode.should.equal('inline')
    await inline.hasTrigger.should.equal(false)
    await inline.title.should.equal('Editor')
  })

  test('Escape does not close an embedded launcher', async function () {
    await render(<template><Launcher @mode="inline" @header="Editor" /></template>)
    const h = new LauncherHarness(ember())
    await h.pressEscape()
    await h.state.should.equal('embedded')
  })

  test('it takes the launcher options of a livery, and the arguments win', async function () {
    const options: LauncherOptions = { mode: 'side-panel', logo: '/logo.svg', header: 'Greenhouse' }
    await render(<template><Launcher @options={{options}} /></template>)
    const h = new LauncherHarness(ember())
    await h.mode.should.equal('side-panel')
    await h.logo.should.equal('/logo.svg')
    await h.title.should.equal('Greenhouse')

    await render(
      <template><Launcher @options={{options}} @mode="inline" @header="Mine" /></template>,
    )
    const mine = new LauncherHarness(ember())
    await mine.mode.should.equal('inline')
    await mine.title.should.equal('Mine')
  })

  test('with no options it is a bubble with the header "Chat" and no logo', async function () {
    await render(<template><Launcher /></template>)
    const h = new LauncherHarness(ember())
    await h.mode.should.equal('bubble')
    await h.triggerLabel.should.equal('Chat')
    await h.logo.should.be.null()
  })

  test('it can start open', async function () {
    await render(<template><Launcher @startOpen={{true}} /></template>)
    await new LauncherHarness(ember()).state.should.equal('open')
  })

  test('it yields its state and a close action to the content', async function () {
    await render(
      <template>
        <Launcher @startOpen={{true}} as |launcher|>
          <p data-test-launcher-state>{{launcher.state}}</p>
          <Button {{on "click" launcher.close}}>Done</Button>
        </Launcher>
      </template>,
    )
    const h = new LauncherHarness(ember())
    const state = ForemanHarness.at(ember(), testId('launcher-state'))
    await state.text.should.equal('open')
    await h.content.should.contain('Done')
    await ContentHarness.at(ember(), testId('launcher-content')).click('Done')
    await h.state.should.equal('closed')
    await state.text.should.equal('closed')
  })
})

/** The content of a launcher in these tests. */
class ContentHarness extends ForemanHarness {
  /** Clicks the button with this label. */
  async click(label: string): Promise<void> {
    await this.elementBy(role('button', { name: label })).click()
  }
}
