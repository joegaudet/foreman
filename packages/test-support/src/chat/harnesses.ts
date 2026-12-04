// The harnesses of the chat components of @foreman-ts/ember (M4). Each one extends
// ForemanHarness: `state()` reads the `data-state` of the host (the state of its machine), and
// `text()` reads its text. Tests use only these harnesses and the `should` matchers.
import { Harness, label, role, testId } from '@harnessed-ts/core'
import type { EnvConfig, Selector } from '@harnessed-ts/core'
import { ForemanHarness } from '../foreman-harness'
import type { FakeChatConnection, FakeCommand } from './fake-connection'
import type { FakeToast, FakeToasts } from './fake-toasts'

/** The helpers that the chat harnesses share. */
abstract class ChatPartHarness extends ForemanHarness {
  /** The trimmed text of the element with the test id `id`. */
  protected async textOf(id: string): Promise<string> {
    return (await this.elementBy(testId(id)).text()).trim()
  }

  /** The trimmed texts of all the elements with the test id `id`. None gives []. */
  protected async textsOf(id: string): Promise<string[]> {
    const texts = await this.elementBy(testId(id)).texts()
    return texts.map(text => text.trim())
  }

  /** True when an element with the test id `id` is in the host. */
  protected async has(id: string): Promise<boolean> {
    return (await this.elementBy(testId(id)).count()) > 0
  }

  /** Clicks the button with this accessible name. */
  protected async press(name: string): Promise<void> {
    await this.elementBy(role('button', { name })).click()
  }

  /** True when the button with this accessible name is enabled. */
  protected async enabled(name: string): Promise<boolean> {
    return this.elementBy(role('button', { name })).isEnabled()
  }
}

/** `<Foreman::ToolCall>`: one tool call. `state()` is the state of the tool-call machine. */
@Harness({ host: testId('foreman-tool-call') })
export class ToolCallHarness extends ChatPartHarness {
  /** The name of the tool. */
  name(): Promise<string> {
    return this.textOf('foreman-tool-name')
  }

  /** The arguments, as JSON text. */
  arguments(): Promise<string> {
    return this.textOf('foreman-tool-arguments')
  }

  /** The result, as text. */
  result(): Promise<string> {
    return this.textOf('foreman-tool-result')
  }

  /** Why the call failed or was denied. */
  reason(): Promise<string> {
    return this.textOf('foreman-tool-reason')
  }

  /** The handle of the full output, when the server cut the output. */
  outputHandle(): Promise<string> {
    return this.textOf('foreman-tool-handle')
  }

  /** True while the tool runs (a progress indicator shows). */
  isRunning(): Promise<boolean> {
    return this.has('foreman-tool-progress')
  }
}

/** `<Foreman::Approval>`: a human-in-the-loop step. `state()` is the state of its machine. */
@Harness({ host: testId('foreman-approval') })
export class ApprovalHarness extends ChatPartHarness {
  /** `approval`, `form` or `choice`. */
  kind(): Promise<string | null> {
    return this.self.attribute('data-kind')
  }

  prompt(): Promise<string> {
    return this.textOf('foreman-approval-prompt')
  }

  approve(): Promise<void> {
    return this.press('Approve')
  }

  deny(): Promise<void> {
    return this.press('Deny')
  }

  /** Selects a choice of a `choice` step. */
  choose(option: string): Promise<void> {
    return this.press(option)
  }

  /** The choices of a `choice` step. */
  choices(): Promise<string[]> {
    return this.textsOf('foreman-approval-choice')
  }

  /** Fills a field of a `form` step. The name of the text box is the label of the field. */
  async fill(field: string, value: string): Promise<void> {
    await this.elementBy(role('textbox', { name: field })).fill(value)
  }

  /** Sends the form of a `form` step. */
  submit(): Promise<void> {
    return this.press('Submit')
  }

  /** The messages of the fields of a `form` step that are not valid. */
  async formErrors(): Promise<string[]> {
    const texts = await this.elementBy(role('alert')).texts()
    return texts.map(text => text.trim()).filter(text => text !== '')
  }

  /** True when the buttons of the step accept a click. */
  isOpen(): Promise<boolean> {
    return this.has('foreman-approval-actions')
  }

  /** The message of the last failure to send the answer. */
  error(): Promise<string> {
    return this.textOf('foreman-approval-error')
  }

  /** The text that shows after the answer. */
  answered(): Promise<string> {
    return this.textOf('foreman-approval-answered')
  }
}

/** The markdown of a message: Marquetry markdown blocks. */
@Harness({ host: testId('foreman-markdown') })
export class MarkdownHarness extends ChatPartHarness {
  /** The kind of each block: `paragraph`, `heading`, `code`, `list` and the others. */
  async blocks(): Promise<string[]> {
    const blocks = await this.elementBy(testId('foreman-block')).all()
    const kinds = await Promise.all(blocks.map(block => block.attribute('data-test-foreman-block')))
    return kinds.map(kind => kind ?? '')
  }

  /** The text of the code blocks. */
  code(): Promise<string[]> {
    return this.textsOf('foreman-code')
  }

  /** The text of the strong (bold) parts. */
  strong(): Promise<string[]> {
    return this.textsOf('foreman-strong')
  }

  /** The text of the links. */
  links(): Promise<string[]> {
    return this.textsOf('foreman-link')
  }
}

/** `<Foreman::Turn>`: one turn. `state()` is the state of the turn machine. */
@Harness({ host: testId('foreman-turn') })
export class TurnHarness extends ChatPartHarness {
  /** The name of the author (the persona of an agent). */
  author(): Promise<string> {
    return this.textOf('foreman-turn-author')
  }

  /** `user` or `agent`. */
  authorKind(): Promise<string | null> {
    return this.self.attribute('data-author')
  }

  /** The status label of the turn. */
  status(): Promise<string> {
    return this.textOf('foreman-turn-status')
  }

  /** The text of the messages. */
  body(): Promise<string> {
    return this.textOf('foreman-turn-body')
  }

  /** The cost and the tokens of the turn. */
  cost(): Promise<string> {
    return this.textOf('foreman-turn-cost')
  }

  /** The message of the failure of the turn. */
  error(): Promise<string> {
    return this.textOf('foreman-turn-error')
  }

  /** The number of gen-UI parts that the Marquetry renderer shows. */
  uiParts(): Promise<number> {
    return this.elementBy(testId('foreman-ui')).count()
  }

  /** The texts of the `thinking` parts. */
  thinking(): Promise<string[]> {
    return this.textsOf('foreman-thinking-text')
  }

  /** True when the first `thinking` part shows its text. It is collapsed by default. */
  async thinkingOpen(): Promise<boolean> {
    return (await this.elementBy(testId('foreman-thinking')).attribute('open')) !== null
  }

  /** Opens or closes the first `thinking` part. */
  async toggleThinking(): Promise<void> {
    await this.elementBy(testId('foreman-thinking-toggle')).click()
  }

  /** The results and the errors of the `tool-result` parts that show. */
  toolResults(): Promise<string[]> {
    return this.textsOf('foreman-tool-result-part')
  }

  /** The file parts. */
  files(): Promise<string[]> {
    return this.textsOf('foreman-file')
  }

  /** The accent color of the persona (the `--foreman-accent` of the host), or null. */
  accent(): Promise<string | null> {
    return this.self.attribute('data-accent')
  }

  get markdown(): MarkdownHarness {
    return this.childHarness(MarkdownHarness)
  }

  get toolCalls(): ToolCallHarness {
    return this.childHarness(ToolCallHarness)
  }

  get approvals(): ApprovalHarness {
    return this.childHarness(ApprovalHarness)
  }
}

/** `<Foreman::Thread>`: the turns of the visible path. `state()` is the session state. */
@Harness({ host: testId('foreman-thread') })
export class ThreadHarness extends ChatPartHarness {
  /** The turns. `thread.turns.nth(1)` is the second turn. */
  get turns(): TurnHarness {
    return this.childHarness(TurnHarness)
  }

  /** The number of turns that show. */
  turnCount(): Promise<number> {
    return this.turns.count()
  }

  /** The author of each turn, in order. */
  authors(): Promise<string[]> {
    return this.textsOf('foreman-turn-author')
  }

  /** The text of each turn, in order. */
  bodies(): Promise<string[]> {
    return this.textsOf('foreman-turn-body')
  }

  /** The text that shows when the thread has no turn. */
  empty(): Promise<string> {
    return this.textOf('foreman-thread-empty')
  }
}

/** `<Foreman::Composer>`. `state()` is `ready`, `locked`, `offline` or `editing`. */
@Harness({ host: testId('foreman-composer') })
export class ComposerHarness extends ChatPartHarness {
  /** The text in the message field. */
  value(): Promise<string> {
    return this.elementBy(label('Message')).inputValue()
  }

  /** Writes text in the message field. */
  async type(text: string): Promise<void> {
    await this.elementBy(label('Message')).fill(text)
  }

  /** Clicks Send. */
  send(): Promise<void> {
    return this.press('Send')
  }

  /** Writes a message and sends it. */
  async write(text: string): Promise<void> {
    await this.type(text)
    await this.send()
  }

  /** Sends with the Enter key in the message field. */
  async pressEnter(): Promise<void> {
    await this.elementBy(label('Message')).press('Enter')
  }

  canSend(): Promise<boolean> {
    return this.enabled('Send')
  }

  /** True when the message field accepts text. */
  isWritable(): Promise<boolean> {
    return this.elementBy(label('Message')).isEnabled()
  }

  /** The note above the field (locked, offline, editing). */
  note(): Promise<string> {
    return this.textOf('foreman-composer-note')
  }

  /** The texts of the messages in the offline queue. */
  queued(): Promise<string[]> {
    return this.textsOf('foreman-queued')
  }

  /** Attaches files. */
  async attach(...files: File[]): Promise<void> {
    await this.elementBy(label('Attach files')).upload(files)
  }

  /** The names of the attached files. */
  attachments(): Promise<string[]> {
    return this.textsOf('foreman-attachment')
  }

  /** Stops the edit of an earlier message. */
  cancelEdit(): Promise<void> {
    return this.press('Cancel edit')
  }

  /** The text of the actions slot (for example the voice button). */
  actions(): Promise<string> {
    return this.textOf('foreman-composer-actions')
  }
}

/** `<Foreman::TurnBar>`. `state()` is the state of the session machine. */
@Harness({ host: testId('foreman-turn-bar') })
export class TurnBarHarness extends ChatPartHarness {
  /** Who holds the turn, as text. */
  holder(): Promise<string> {
    return this.textOf('foreman-holder')
  }

  stop(): Promise<void> {
    return this.press('Stop')
  }

  /** The cost and the tokens of the session. Empty before the server gives them. */
  async sessionCost(): Promise<string> {
    return (await this.has('foreman-session-cost')) ? this.textOf('foreman-session-cost') : ''
  }

  canStop(): Promise<boolean> {
    return this.enabled('Stop')
  }

  regenerate(): Promise<void> {
    return this.press('Regenerate')
  }

  canRegenerate(): Promise<boolean> {
    return this.enabled('Regenerate')
  }

  edit(): Promise<void> {
    return this.press('Edit')
  }

  canEdit(): Promise<boolean> {
    return this.enabled('Edit')
  }

  /** The branch navigator: `2 of 3`. Empty when the last turn has no other branch. */
  async branch(): Promise<string> {
    return (await this.has('foreman-branch')) ? this.textOf('foreman-branch') : ''
  }

  previousBranch(): Promise<void> {
    return this.press('Previous branch')
  }

  nextBranch(): Promise<void> {
    return this.press('Next branch')
  }
}

/** `<Foreman::AgentPicker>`. `state()` is the state of the session machine. */
@Harness({ host: testId('foreman-agent-picker') })
export class AgentPickerHarness extends ChatPartHarness {
  /** The value of the turn mode select. */
  async mode(): Promise<string> {
    const [value] = await this.elementBy(label('Turn mode')).selectedOptions()
    return value ?? ''
  }

  async setMode(mode: string): Promise<void> {
    await this.elementBy(label('Turn mode')).selectOption(mode)
  }

  /** True when the mode select accepts a change (only while the session is idle). */
  canSetMode(): Promise<boolean> {
    return this.elementBy(label('Turn mode')).isEnabled()
  }

  /** The names of all the agents. */
  agents(): Promise<string[]> {
    return this.textsOf('foreman-agent-name')
  }

  isSelected(agent: string): Promise<boolean> {
    return this.elementBy(role('checkbox', { name: agent })).isChecked()
  }

  /** Selects the agent, or clears it. */
  async toggle(agent: string): Promise<void> {
    await this.elementBy(role('checkbox', { name: agent })).click()
  }

  /** The agents that answer the next message, in order, as text. */
  order(): Promise<string> {
    return this.textOf('foreman-agent-order')
  }
}

/** `<Foreman::SkillsPanel>`. */
@Harness({ host: testId('foreman-skills-panel') })
export class SkillsPanelHarness extends ChatPartHarness {
  /** The names of the skills. */
  skills(): Promise<string[]> {
    return this.textsOf('foreman-skill-name')
  }

  isEnabled(skill: string): Promise<boolean> {
    return this.elementBy(role('switch', { name: skill })).isChecked()
  }

  /** True when the user can turn the skill on or off (a pinned skill stays on). */
  canToggle(skill: string): Promise<boolean> {
    return this.elementBy(role('switch', { name: skill })).isEnabled()
  }

  async toggle(skill: string): Promise<void> {
    await this.elementBy(role('switch', { name: skill })).click()
  }

  /** The names of the pinned skills. */
  pinned(): Promise<string[]> {
    return this.namesWith('data-pinned')
  }

  /** The names of the skills that a rule trigger turned on. */
  triggered(): Promise<string[]> {
    return this.namesWith('data-triggered')
  }

  /** The names of the skill rows that have the attribute `name` set to `true`. */
  protected async namesWith(name: string): Promise<string[]> {
    const names: string[] = []
    for (const row of await this.elementBy(testId('foreman-skill')).all()) {
      if ((await row.attribute(name)) === 'true')
        names.push((await row.attribute('data-name')) ?? '')
    }
    return names
  }
}

/** `<Foreman::Presence>`. */
@Harness({ host: testId('foreman-presence') })
export class PresenceHarness extends ChatPartHarness {
  /** The names of the members. */
  members(): Promise<string[]> {
    return this.textsOf('foreman-member-name')
  }

  /** The name of the member that holds the turn, or an empty text. */
  async holder(): Promise<string> {
    return (await this.has('foreman-presence-holder')) ? this.textOf('foreman-presence-holder') : ''
  }
}

/** `<Foreman::Chat>`: the full chat. `state()` is the state of the session machine. */
@Harness({ host: testId('foreman-chat') })
export class ChatHarness extends ChatPartHarness {
  get thread(): ThreadHarness {
    return this.childHarness(ThreadHarness)
  }

  get composer(): ComposerHarness {
    return this.childHarness(ComposerHarness)
  }

  get turnBar(): TurnBarHarness {
    return this.childHarness(TurnBarHarness)
  }

  get agentPicker(): AgentPickerHarness {
    return this.childHarness(AgentPickerHarness)
  }

  get skillsPanel(): SkillsPanelHarness {
    return this.childHarness(SkillsPanelHarness)
  }

  get presence(): PresenceHarness {
    return this.childHarness(PresenceHarness)
  }

  /** The text of the last stream error. */
  streamError(): Promise<string> {
    return this.textOf('foreman-stream-error')
  }

  /** The text of the last command that the server refused. */
  commandError(): Promise<string> {
    return this.textOf('foreman-command-error')
  }
}

/**
 * The server side of a test: it reads the commands that the session sent to a
 * FakeChatConnection, so a test checks them with the `should` matchers. It reads no element.
 */
export class ConnectionHarness extends ForemanHarness {
  readonly connection: FakeChatConnection

  constructor(env: EnvConfig, connection: FakeChatConnection, parentScope?: readonly Selector[]) {
    super(env, parentScope)
    this.connection = connection
  }

  /** The commands that the session sent, the oldest first. */
  async commands(): Promise<FakeCommand[]> {
    return [...this.connection.sent]
  }

  /** The last command, or null. */
  async lastCommand(): Promise<FakeCommand | null> {
    return this.connection.sent.at(-1) ?? null
  }

  /** The types of the commands, in order. */
  async commandTypes(): Promise<string[]> {
    return this.connection.sent.map(command => command.type)
  }

  /**
   * The names of the attachments of the last message that have their bytes, so the connection
   * can upload them.
   */
  async uploads(): Promise<string[]> {
    const last = [...this.connection.sent].reverse().find(command => command.type === 'message')
    const attachments = (last as { attachments?: unknown } | undefined)?.attachments
    if (!Array.isArray(attachments)) return []
    return attachments.flatMap((file: { name?: unknown; file?: unknown }) =>
      file.file instanceof Blob && typeof file.name === 'string' ? [file.name] : [],
    )
  }

  /** True while a session is connected. */
  async isConnected(): Promise<boolean> {
    return this.connection.connected
  }
}

/** Reads the toasts that a FakeToasts got, so a test checks them with the `should` matchers. */
export class ToastsHarness extends ForemanHarness {
  readonly toasts: FakeToasts

  constructor(env: EnvConfig, toasts: FakeToasts, parentScope?: readonly Selector[]) {
    super(env, parentScope)
    this.toasts = toasts
  }

  /** The toasts, the oldest first. */
  async shown(): Promise<FakeToast[]> {
    return [...this.toasts.shown]
  }
}
