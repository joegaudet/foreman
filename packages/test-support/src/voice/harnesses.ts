// The harnesses of the voice components (M5): VoiceButton and SpeechIndicator. Both extend
// ForemanHarness, so `state()` gives the state of the voice machine.
import { Harness, role, testId } from '@harnessed-ts/core'
import { ForemanHarness } from '../foreman-harness'

/** `<VoiceButton>`: push to talk, toggle and duplex. */
@Harness({ host: testId('voice-button') })
export class VoiceButtonHarness extends ForemanHarness {
  get #button() {
    return this.elementBy(role('button'))
  }

  /** The mode: `push-to-talk`, `toggle` or `duplex`. */
  async mode(): Promise<string | null> {
    return this.self.attribute('data-mode')
  }

  /** The label of the button, which tells what a press does. */
  async label(): Promise<string> {
    return this.#button.text()
  }

  /** True when the button shows that the voice is on (toggle and duplex). */
  async isPressed(): Promise<boolean> {
    return (await this.#button.attribute('aria-pressed')) === 'true'
  }

  async isEnabled(): Promise<boolean> {
    return this.#button.isEnabled()
  }

  /** The message of the error, or null. */
  async error(): Promise<string | null> {
    const alert = this.elementBy(role('alert'))
    return (await alert.isAbsent()) ? null : alert.text()
  }

  /**
   * The `style` attributes of the host and of the error. A strict Content Security Policy
   * refuses them (ADR 0146), so the button has none.
   */
  async styleAttributes(): Promise<string[]> {
    const alert = this.elementBy(role('alert'))
    const styles = [
      await this.self.attribute('style'),
      (await alert.isAbsent()) ? null : await alert.attribute('style'),
    ]
    return styles.filter((style): style is string => style !== null)
  }

  /**
   * Presses the button once with the pointer. In push-to-talk mode, it holds the button for
   * the time of the press: the voice listens, then stops.
   */
  async press(): Promise<void> {
    await this.#button.click()
  }

  /** Presses a key on the button (push to talk: Space or Enter holds it for the press). */
  async pressKey(key: string): Promise<void> {
    await this.#button.press(key)
  }
}

/** `<SpeechIndicator>`: the audio-reactive indicator. */
@Harness({ host: testId('speech-indicator') })
export class SpeechIndicatorHarness extends ForemanHarness {
  /** The preset: `orb`, `bars`, `ring`, `waveform`, or `custom` for a host component. */
  async preset(): Promise<string | null> {
    return this.self.attribute('data-preset')
  }

  /** The level that the indicator shows now, from 0 to 1. */
  async level(): Promise<number> {
    return Number((await this.self.attribute('data-level')) ?? 0)
  }

  /** True when the indicator does not animate (`prefers-reduced-motion`). */
  async isReducedMotion(): Promise<boolean> {
    return (await this.self.attribute('data-motion')) === 'reduced'
  }

  /** The accessible label, from the state. */
  async label(): Promise<string | null> {
    return this.self.attribute('aria-label')
  }

  /** The `nonce` of the style element, for a strict Content Security Policy, or null. */
  async styleNonce(): Promise<string | null> {
    return this.elementBy(testId('speech-indicator-style')).attribute('nonce')
  }
}
