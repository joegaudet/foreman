// The harness of the turn machine story (app/stories/machines/turn-machine.story.gts). It has no
// @Harness decorator, so it finds the host of ForemanHarness: `data-test-foreman`.
import { role } from '@harnessed-ts/core'
import { ForemanHarness } from '@foreman-ts/test-support'

export class TurnDemoHarness extends ForemanHarness {
  /** Clicks the button that sends the event with this label. */
  async send(label: string): Promise<void> {
    await this.elementBy(role('button', { name: label })).click()
  }
}
