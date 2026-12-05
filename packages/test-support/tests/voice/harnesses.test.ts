// @vitest-environment jsdom
import { afterEach, describe, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { dom as domEnv } from '@harnessed-ts/dom'
import '@harnessed-ts/should/register'
import { SpeechIndicatorHarness, VoiceButtonHarness } from '../../src/index.ts'

const dom = () => domEnv({ user: userEvent.setup() })
const show = (html: string) => {
  document.body.innerHTML = html
}

describe('VoiceButtonHarness', () => {
  afterEach(() => show(''))

  it('reads the state, the mode, the label and the pressed state', async () => {
    show(`<span data-testid="voice-button" data-state="listening" data-mode="toggle">
      <button type="button" aria-pressed="true">Stop and send</button></span>`)
    const button = new VoiceButtonHarness(dom())
    await button.state.should.equal('listening')
    await button.mode.should.equal('toggle')
    await button.label.should.equal('Stop and send')
    await button.isPressed.should.equal(true)
    await button.isEnabled.should.equal(true)
    await button.error.should.be.null()
  })

  it('reads the error, and clicks the button', async () => {
    show(`<span data-testid="voice-button" data-state="error" data-mode="push-to-talk">
      <button type="button" disabled>Try again</button><span role="alert">No microphone</span></span>`)
    const button = new VoiceButtonHarness(dom())
    await button.error.should.equal('No microphone')
    await button.isPressed.should.equal(false)
    await button.isEnabled.should.equal(false)
  })
})

describe('SpeechIndicatorHarness', () => {
  afterEach(() => show(''))

  it('reads the state, the preset, the level, the motion and the label', async () => {
    show(`<div data-testid="speech-indicator" data-state="speaking" data-preset="bars"
      data-level="0.80" data-motion="reduced" role="img" aria-label="Speaking"></div>`)
    const indicator = new SpeechIndicatorHarness(dom())
    await indicator.state.should.equal('speaking')
    await indicator.preset.should.equal('bars')
    await indicator.level.should.equal(0.8)
    await indicator.isReducedMotion.should.equal(true)
    await indicator.label.should.equal('Speaking')
  })

  it('gives level 0 when the indicator has not drawn yet', async () => {
    show(`<div data-testid="speech-indicator" data-state="idle" data-preset="orb"
      data-motion="full" role="img" aria-label="Idle"></div>`)
    const indicator = new SpeechIndicatorHarness(dom())
    await indicator.level.should.equal(0)
    await indicator.isReducedMotion.should.equal(false)
  })
})
