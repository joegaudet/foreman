import { label, role, testId } from '@harnessed-ts/core'
import { ember } from '@harnessed-ts/ember'
import { ForemanHarness } from '@foreman-ts/test-support'

/**
 * The harness of the live demo of the site (`ForemanDemo`). The chat, the livery and the voice
 * button inside it have their own harnesses in `@foreman-ts/test-support`. `demoHarness()` puts
 * it on the host of the demo, `data-test-foreman-demo`.
 */
export class DemoHarness extends ForemanHarness {
  /** The source of the answers: `replay`, `openrouter`, `anthropic` or `openai`. */
  mode(): Promise<string | null> {
    return this.self.attribute('data-mode')
  }

  /** The line that tells where the answers come from. */
  async status(): Promise<string> {
    return (await this.elementBy(testId('demo-status')).text()).trim()
  }

  /** The texts of the recorded prompts. */
  async prompts(): Promise<string[]> {
    return (await this.elementBy(testId('demo-prompt')).texts()).map(text => text.trim())
  }

  /** Sends a recorded prompt. */
  async ask(prompt: string): Promise<void> {
    await this.elementBy(role('button', { name: prompt })).click()
  }

  /** The scene of the demo: `chat`, `agents`, `history`, `ui` or `approvals`. */
  scene(): Promise<string | null> {
    return this.self.attribute('data-scene')
  }

  /** Selects a scene by its name. */
  async chooseScene(name: string): Promise<void> {
    await this.elementBy(label('Scene')).selectOption(name)
  }

  /** True when the page shows the menu of the answer sources. */
  async hasSources(): Promise<boolean> {
    return !(await this.elementBy(label('Answers')).isAbsent())
  }

  /** Selects a livery by its name. */
  async chooseLivery(name: string): Promise<void> {
    await this.elementBy(label('Livery')).selectOption(name)
  }

  /** Selects the source of the answers. */
  async chooseSource(source: string): Promise<void> {
    await this.elementBy(label('Answers')).selectOption(source)
  }

  /** Types the API key of the visitor. */
  async enterKey(key: string): Promise<void> {
    await this.elementBy(label('API key')).fill(key)
  }

  /** True when the page shows the button that signs in with OpenRouter. */
  async canSignIn(): Promise<boolean> {
    return !(await this.elementBy(role('button', { name: 'Sign in with OpenRouter' })).isAbsent())
  }
}

/** The harness of the demo on the page of the test. */
export function demoHarness(): DemoHarness {
  return DemoHarness.at(ember(), testId('foreman-demo'))
}
