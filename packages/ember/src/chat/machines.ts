// The machines of the chat UI (ADR 0030). The session, turn and tool-call machines of
// @foreman-ts/machines hold the state of the server. These machines hold the state that only
// this client has: the offline queue, the answer of an approval, and the composer mode.
import { Machine, State, transition } from '@switchyard-ts/core'
import type { ChatAttachment } from './connection.ts'

/** A user message that waits in the offline queue. */
export interface QueuedMessage {
  /** A local id. */
  id: string
  text: string
  /** The files of the message. The connection uploads them when the message goes. */
  attachments: readonly ChatAttachment[]
}

export class OutboxStates extends State {
  declare private readonly brand: never
  /** The connection is open. Messages go to the server at once. */
  static Online = OutboxStates.of('online')
  /** The connection is closed. Messages wait in the queue. */
  static Offline = OutboxStates.of('offline')
}

/** The offline queue of the user messages (ADR 0010). */
export class OutboxMachine extends Machine<OutboxStates> {
  /** The messages that wait, the oldest first. */
  queue: readonly QueuedMessage[] = []

  @transition({ from: OutboxStates.Online, to: OutboxStates.Offline })
  disconnect() {}

  @transition({ from: OutboxStates.Offline, to: OutboxStates.Online })
  connect() {}

  @transition({ from: OutboxStates.Offline })
  enqueue(message: QueuedMessage) {
    this.queue = [...this.queue, message]
  }

  /** Empties the queue. The session sends the messages that it read before. */
  @transition({ from: OutboxStates.Online })
  drain() {
    this.queue = []
  }
}

export class ApprovalStates extends State {
  declare private readonly brand: never
  /** The step waits for the answer of a person. */
  static Open = ApprovalStates.of('open')
  /** The answer goes to the server. */
  static Sending = ApprovalStates.of('sending')
  static Answered = ApprovalStates.of('answered', { final: true })
  /** The server did not get the answer. The person can send it again. */
  static Failed = ApprovalStates.of('failed')
}

/** The answer of one human-in-the-loop step (approval, form or choice). */
export class ApprovalMachine extends Machine<ApprovalStates> {
  /** The message of the last failure, or null. */
  error: string | null = null

  @transition({ from: [ApprovalStates.Open, ApprovalStates.Failed], to: ApprovalStates.Sending })
  submit() {
    this.error = null
  }

  /** The server has the answer, from this person or from another person. */
  @transition({
    from: [ApprovalStates.Open, ApprovalStates.Sending, ApprovalStates.Failed],
    to: ApprovalStates.Answered,
  })
  confirm() {}

  @transition({ from: ApprovalStates.Sending, to: ApprovalStates.Failed })
  fail(message: string) {
    this.error = message
  }
}

export class ComposerStates extends State {
  declare private readonly brand: never
  /** The composer writes a new message. */
  static Compose = ComposerStates.of('compose')
  /** The composer writes a new version of an earlier user message (a new branch). */
  static Editing = ComposerStates.of('editing')
}

/** The mode of the composer. */
export class ComposerMachine extends Machine<ComposerStates> {
  /** The id of the user turn that the composer edits, or null. */
  editOf: string | null = null

  @transition({
    from: [ComposerStates.Compose, ComposerStates.Editing],
    to: ComposerStates.Editing,
  })
  edit(turn: string) {
    this.editOf = turn
  }

  @transition({ from: ComposerStates.Editing, to: ComposerStates.Compose })
  done() {
    this.editOf = null
  }
}
