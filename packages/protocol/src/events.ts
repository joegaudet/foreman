// The session events. Each one goes over Dovetail in the room of its session (ADR 0010). The
// server sends all of them except `tool.result`, which a client sends when it ran a tool for
// the server (ADR 0008).
import type { JsonObject, JsonValue } from './json'
import type { MachineName, SessionEventName, ToolCallEventName, TurnEventName } from './machines'

/** The fields of each event. */
export interface EventEnvelope {
  /** The protocol version. */
  v: 1
  /** The id of the session. */
  session: string
  /** The order of the event in the session, from 0. The sender counts up by 1. */
  seq: number
  /** The time that the sender made the event, in ISO 8601. */
  at: string
}

/** Text that the model streams into a message of a turn. */
export interface TokenDeltaEvent extends EventEnvelope {
  type: 'token.delta'
  turn: string
  message: string
  text: string
}

interface MachineEventOf<M extends MachineName, E extends string> extends EventEnvelope {
  type: 'machine'
  machine: M
  /** The id of the machine: the session id, the turn id or the tool-call id. */
  id: string
  event: E
  args: JsonValue[]
}

/** An event of a machine. A client applies it to its copy of the machine (ADR 0003). */
export type MachineEvent =
  | MachineEventOf<'session', SessionEventName>
  | MachineEventOf<'turn', TurnEventName>
  | MachineEventOf<'tool-call', ToolCallEventName>

/** The server asks a client to run a tool (the tool runs in the client). */
export interface ToolCallEvent extends EventEnvelope {
  type: 'tool.call'
  toolCall: string
  turn: string
  name: string
  arguments: JsonObject
}

/** The result of a tool that a client ran. */
export type ToolResultEvent = EventEnvelope & {
  type: 'tool.result'
  toolCall: string
} & ({ ok: true; result: JsonValue } | { ok: false; error: { message: string; code?: string } })

/** A person or an agent in a session. */
export interface PresenceMember {
  id: string
  kind: 'user' | 'agent'
  name?: string
}

/** The people and agents in a session, and who holds the turn. */
export interface PresenceEvent extends EventEnvelope {
  type: 'presence'
  members: PresenceMember[]
  /** The id of the member that holds the turn, or null. */
  holder: string | null
}

export const NOTIFICATION_KINDS = ['run-done', 'approval-needed', 'error'] as const
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

/** A notification: a run is done, or an approval is necessary. */
export interface NotificationEvent extends EventEnvelope {
  type: 'notification'
  kind: NotificationKind
  title: string
  turn?: string
  toolCall?: string
}

/** An error of the session stream. HTTP errors are JSON:API error objects (errors.ts). */
export interface ErrorEvent extends EventEnvelope {
  type: 'error'
  code: string
  message: string
}

/**
 * A person answered the approval of a tool call. The server sends it after the answer, so the
 * process that runs the turn (this one, another one, or a new one after a restart) resumes the
 * tool call: it runs the call when `approved` is true, and denies it when it is false.
 */
export interface ToolResumeEvent extends EventEnvelope {
  type: 'tool.resume'
  toolCall: string
  turn: string
  approval: string
  approved: boolean
  /** Why the call is denied, when `approved` is false. */
  reason?: string
}

/** The events that the server sends. */
export type ServerEvent =
  | TokenDeltaEvent
  | MachineEvent
  | ToolCallEvent
  | PresenceEvent
  | NotificationEvent
  | ErrorEvent
  | ToolResumeEvent

/** The events that a client sends. */
export type ClientEvent = ToolResultEvent

/** Each session event. */
export type SessionEvent = ServerEvent | ClientEvent

export const SERVER_EVENT_TYPES = [
  'token.delta',
  'machine',
  'tool.call',
  'presence',
  'notification',
  'error',
  'tool.resume',
] as const satisfies readonly ServerEvent['type'][]

export const CLIENT_EVENT_TYPES = ['tool.result'] as const satisfies readonly ClientEvent['type'][]
