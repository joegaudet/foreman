// The seam between the chat and the server (ADR 0031). A connection gives the session the
// events and the resources of the store feed, and sends the commands of the user. The
// Dovetail connection (dovetail.ts) is the real one. `FakeChatConnection` of
// @foreman-ts/test-support is the one of the tests and the stories.
import type { JsonValue, TurnMode } from '@foreman-ts/protocol'

/** A file that the user attaches to a message. */
export interface ChatAttachment {
  name: string
  mediaType: string
  url: string
}

/** A command of the user. The connection sends it to the server. */
export type ChatCommand =
  /** A new user message. `parent` is the last turn of the visible path. */
  | {
      type: 'message'
      text: string
      parent: string | null
      agents: string[]
      attachments: ChatAttachment[]
    }
  /** A new version of the user turn `turn`: a new branch at the parent of the turn. */
  | { type: 'edit'; turn: string; text: string; parent: string | null; agents: string[] }
  /** A new answer of `agent` for the agent turn `turn`: a new branch at its parent. */
  | { type: 'regenerate'; turn: string; parent: string | null; agent: string }
  /** Stops the agents that hold the turn. */
  | { type: 'stop' }
  /** The answer of a human-in-the-loop step. */
  | { type: 'answer'; approval: string; answer: JsonValue }
  /** A new turn mode for the session. */
  | { type: 'mode'; mode: TurnMode }
  /** Turns a skill on or off for the session. */
  | { type: 'skill'; skill: string; enabled: boolean }
  /** The result of a tool that ran in this client (a `tool.result` event, ADR 0026). */
  | ({ type: 'tool-result'; toolCall: string } & (
      { ok: true; result: JsonValue } | { ok: false; error: { message: string } }
    ))

/** What a connection gives to the session. */
export interface ChatSink {
  /**
   * A session event as it arrived: JSON text or a value. The session checks it with
   * `parseEvent` (the trust boundary, ADR 0009) before it uses it.
   */
  event(raw: unknown): void
  /** A JSON:API resource of the store feed: a session, turn, message, tool call or approval. */
  resource(raw: unknown): void
  /** The connection opened (true) or closed (false). */
  online(open: boolean): void
}

/** The transport of one session. */
export interface ChatConnection {
  /** Starts to give events and resources to `sink`. Returns a function that stops it. */
  connect(sink: ChatSink): () => void
  /** Sends a command. It rejects when the server refuses it. */
  send(command: ChatCommand): Promise<void>
}
