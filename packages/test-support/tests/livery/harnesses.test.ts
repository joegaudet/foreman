// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { dom as domEnv } from '@harnessed-ts/dom'
import '@harnessed-ts/should/register'
import { LauncherHarness, LiveryHarness } from '../../src/index.ts'

const dom = () => domEnv({ user: userEvent.setup() })

const show = (html: string) => {
  document.body.innerHTML = html
}

// The markup of <Launcher> and <Livery> in @foreman-ts/ember, with the test ids of jsdom.
const launcher = (state: string, mode = 'bubble') => `
  <div data-testid="launcher" data-state="${state}" data-mode="${mode}">
    <button data-testid="launcher-trigger" aria-label="Harbor Desk"
      aria-expanded="${state === 'open'}">Open</button>
    <section data-testid="launcher-panel" role="dialog" ${state === 'closed' ? 'hidden' : ''}>
      <img data-testid="launcher-logo" src="/logo.svg" alt="">
      <h2 data-testid="launcher-title">Harbor Desk</h2>
      <button data-testid="launcher-close" aria-label="Close">x</button>
      <div data-testid="launcher-content"> Chat goes here </div>
    </section>
  </div>`

describe('LauncherHarness', () => {
  afterEach(() => show(''))

  it('reads the state, the mode, the title, the logo and the content', async () => {
    show(launcher('open', 'side-panel'))
    const h = new LauncherHarness(dom())
    await h.state.should.equal('open')
    await h.mode.should.equal('side-panel')
    await h.title.should.equal('Harbor Desk')
    await h.logo.should.equal('/logo.svg')
    await h.content.should.equal('Chat goes here')
    await h.isExpanded.should.equal(true)
    await h.triggerLabel.should.equal('Harbor Desk')
  })

  it('reads a closed launcher with a hidden panel', async () => {
    show(launcher('closed'))
    const h = new LauncherHarness(dom())
    await h.isExpanded.should.equal(false)
    await h.isPanelVisible.should.equal(false)
  })

  it('gives null for a launcher with no logo and no trigger', async () => {
    show(`<div data-testid="launcher" data-state="embedded" data-mode="inline">
      <section data-testid="launcher-panel" role="region"><h2 data-testid="launcher-title">A</h2></section>
    </div>`)
    const h = new LauncherHarness(dom())
    await h.logo.should.be.null()
    await h.hasTrigger.should.equal(false)
    await h.hasCloseButton.should.equal(false)
    await h.isPanelVisible.should.equal(true)
  })

  it('clicks the trigger and the close button, and presses Escape in the panel', async () => {
    show(launcher('closed'))
    const events: string[] = []
    document.querySelector('[data-testid="launcher-trigger"]')?.addEventListener('click', () => {
      events.push('trigger')
    })
    document.querySelector('[data-testid="launcher-close"]')?.addEventListener('click', () => {
      events.push('close')
    })
    document.querySelector('[data-testid="launcher-panel"]')?.addEventListener('keydown', e => {
      events.push((e as KeyboardEvent).key)
    })
    const h = new LauncherHarness(dom())
    await h.toggle()
    document.querySelector('[data-testid="launcher-panel"]')?.removeAttribute('hidden')
    await h.close()
    await h.pressEscape()
    expect(events).toEqual(['trigger', 'close', 'Escape'])
  })
})

describe('LiveryHarness', () => {
  afterEach(() => show(''))

  it('reads the name and the style sheet of the livery', async () => {
    show(`<div data-testid="livery" data-livery="harbor">
      <style data-testid="livery-style">[data-x] { --primary: #0f766e; }</style>
      <div data-testid="livery-content"> <p>Content</p> </div>
    </div>`)
    const h = new LiveryHarness(dom())
    await h.name.should.equal('harbor')
    await h.text.should.equal('Content')
    await h.css.should.contain('--primary: #0f766e;')
  })
})
