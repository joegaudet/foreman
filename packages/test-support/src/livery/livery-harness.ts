import { Harness, testId } from '@harnessed-ts/core'
import { ForemanHarness } from '../foreman-harness'

/** The harness of `<Livery>` (@foreman-ts/ember). */
@Harness({ host: testId('livery') })
export class LiveryHarness extends ForemanHarness {
  /** The name of the livery. */
  async name(): Promise<string | null> {
    return this.self.attribute('data-livery')
  }

  /** The text of the content of the livery, without its style sheet. */
  override async text(): Promise<string> {
    return (await this.elementBy(testId('livery-content')).text()).trim()
  }

  /** The style sheet that applies the tokens of the livery. */
  async css(): Promise<string> {
    return this.elementBy(testId('livery-style')).text()
  }

  /** The `nonce` of the style element, for a strict Content Security Policy, or null. */
  async styleNonce(): Promise<string | null> {
    return this.elementBy(testId('livery-style')).attribute('nonce')
  }
}
