// The harness of the session machine story (app/stories/machines/session-machine.story.gts).
// It sends the events as the turn machine harness does, and reads the holder of the turn.
import { testId } from '@harnessed-ts/core'
import { TurnDemoHarness } from './turn-demo-harness'

export class SessionDemoHarness extends TurnDemoHarness {
  /** The agent that holds the turn, or `nobody`. */
  async holder(): Promise<string> {
    return (await this.elementBy(testId('holder')).text()).trim()
  }
}
