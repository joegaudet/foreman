// The harness of the voice stories (app/stories/ember). It finds the host
// of ForemanHarness, `data-test-foreman`, and reaches the voice components in it.
import { role, testId } from '@harnessed-ts/core'
import {
  ForemanHarness,
  SpeechIndicatorHarness,
  VoiceButtonHarness,
} from '@foreman-ts/test-support'

export class VoiceDemoHarness extends ForemanHarness {
  /** The voice button of the story. */
  button(): VoiceButtonHarness {
    return this.childHarness(VoiceButtonHarness)
  }

  /** The speech indicator with this test id, or the only one. */
  indicator(id?: string): SpeechIndicatorHarness {
    return id === undefined
      ? this.childHarness(SpeechIndicatorHarness)
      : SpeechIndicatorHarness.at(this._env, testId(id), this._scope)
  }

  /** The last transcript that the story shows. */
  async heard(): Promise<string> {
    return (await this.elementBy(testId('heard')).text()).trim()
  }

  /** The text of the host indicator in the slot of the livery story. */
  async stateBadge(): Promise<string> {
    return (await this.elementBy(testId('state-badge')).text()).trim()
  }

  /** Clicks the control of the story with this label (not the voice button). */
  async send(label: string): Promise<void> {
    await this.elementBy(role('button', { name: label })).click()
  }
}
