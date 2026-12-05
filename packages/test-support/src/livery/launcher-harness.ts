import { Harness, testId } from '@harnessed-ts/core'
import { ForemanHarness } from '../foreman-harness'

/**
 * The harness of `<Launcher>` (@foreman-ts/ember). Its state is the state of the launcher
 * machine: `closed`, `open` or `embedded` (full page and inline).
 */
@Harness({ host: testId('launcher') })
export class LauncherHarness extends ForemanHarness {
  private get trigger() {
    return this.elementBy(testId('launcher-trigger'))
  }

  private get panel() {
    return this.elementBy(testId('launcher-panel'))
  }

  /** The `nonce` of the style element of the layout, for a strict CSP, or null. */
  async styleNonce(): Promise<string | null> {
    return this.elementBy(testId('launcher-style')).attribute('nonce')
  }

  /** The launcher mode: `bubble`, `side-panel`, `full-page` or `inline`. */
  async mode(): Promise<string | null> {
    return this.self.attribute('data-mode')
  }

  /** The header text of the panel. */
  async title(): Promise<string> {
    return (await this.elementBy(testId('launcher-title')).text()).trim()
  }

  /** The URL of the logo, or null when the launcher has no logo. */
  async logo(): Promise<string | null> {
    const logo = this.elementBy(testId('launcher-logo'))
    return (await logo.isAbsent()) ? null : logo.attribute('src')
  }

  /** The text of the content that the launcher yields to. */
  async content(): Promise<string> {
    return (await this.elementBy(testId('launcher-content')).text()).trim()
  }

  /** True when the launcher has a button that opens and closes it (bubble and side panel). */
  async hasTrigger(): Promise<boolean> {
    return !(await this.trigger.isAbsent())
  }

  /** True when the panel has a close button (bubble and side panel). */
  async hasCloseButton(): Promise<boolean> {
    return !(await this.elementBy(testId('launcher-close')).isAbsent())
  }

  /** The accessible name of the trigger. */
  async triggerLabel(): Promise<string | null> {
    return this.trigger.attribute('aria-label')
  }

  /** True when the trigger says that the panel is open (`aria-expanded`). */
  async isExpanded(): Promise<boolean> {
    return (await this.trigger.attribute('aria-expanded')) === 'true'
  }

  /** True when the panel shows. */
  async isPanelVisible(): Promise<boolean> {
    return this.panel.isVisible()
  }

  /** Clicks the trigger: it opens a closed launcher and closes an open one. */
  async toggle(): Promise<void> {
    await this.trigger.click()
  }

  /** Clicks the close button of the panel. */
  async close(): Promise<void> {
    await this.elementBy(testId('launcher-close')).click()
  }

  /** Presses Escape in the panel. */
  async pressEscape(): Promise<void> {
    await this.panel.press('Escape')
  }
}
