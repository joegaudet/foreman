// Presence (ADR 0126). Dovetail has no hook for a join or a leave, so the bridge watches the
// frames of each connection: the `welcome` gives the user, the `ack` of a `join` adds the user
// to the room, and a `leave`, a close or no frame for the timeout takes the connection out.
// The Dovetail client sends a ping on each heartbeat (30 s), so a live connection is never
// quiet for long.
import type { ClientMessage, ServerMessage, ServerTransport } from '@dovetail-ts/protocol'
import type { PresenceMember } from '@foreman-ts/protocol'

/** The timers of the presence: a Dovetail `ServerClock`, or the global scope. */
export interface PresenceClock {
  setTimeout(run: () => void, ms: number): unknown
  clearTimeout(id: unknown): void
}

/** The default presence timeout: two heartbeats of the Dovetail client. */
export const DEFAULT_PRESENCE_TIMEOUT_MS = 60_000

export interface PresenceOptions {
  /** The rooms of the sessions: the session id of a room, or null. */
  sessionOf(room: string): string | null
  /** Called with the members of a session when they change. */
  changed(sessionId: string, members: PresenceMember[]): void
  timeoutMs?: number
  clock?: PresenceClock
}

interface Connection {
  user: string | null
  rooms: Set<string>
  joins: Map<string, string>
  timer: unknown
  transport: ServerTransport
}

/** The timers of the global scope, with a number as the id of each timer. */
function globalClock(): PresenceClock {
  const timers = new Map<unknown, ReturnType<typeof setTimeout>>()
  let next = 0
  return {
    setTimeout: (run, ms) => {
      const id = ++next
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id)
          run()
        }, ms),
      )
      return id
    },
    clearTimeout: id => {
      clearTimeout(timers.get(id))
      timers.delete(id)
    },
  }
}

export class Presence {
  readonly #options: PresenceOptions
  readonly #clock: PresenceClock
  readonly #rooms = new Map<string, Set<Connection>>()

  constructor(options: PresenceOptions) {
    this.#options = options
    this.#clock = options.clock ?? globalClock()
  }

  /** The transport of a connection, with the presence watch on its frames. */
  watch(transport: ServerTransport): ServerTransport {
    const connection: Connection = {
      user: null,
      rooms: new Set(),
      joins: new Map(),
      timer: undefined,
      transport,
    }
    this.#beat(connection)
    transport.onClose(() => this.#drop(connection))
    return {
      open: () => transport.open(),
      close: (code, reason) => transport.close(code, reason),
      get isOpen() {
        return transport.isOpen
      },
      onClose: listener => transport.onClose(listener),
      onMessage: listener =>
        transport.onMessage(message => {
          this.#received(connection, message)
          listener(message)
        }),
      send: message => {
        transport.send(message)
        this.#sent(connection, message)
      },
    }
  }

  #received(connection: Connection, message: ClientMessage): void {
    this.#beat(connection)
    if (message.type === 'join') connection.joins.set(message.id, message.room)
    else if (message.type === 'leave') this.#leave(connection, message.room)
  }

  #sent(connection: Connection, message: ServerMessage): void {
    if (message.type === 'welcome') connection.user = message.user?.id ?? null
    if (!('ref' in message) || typeof message.ref !== 'string') return
    const room = connection.joins.get(message.ref)
    if (room === undefined) return
    connection.joins.delete(message.ref)
    if (message.type === 'ack') this.#join(connection, room)
  }

  /** Starts the timeout of a connection again. */
  #beat(connection: Connection): void {
    this.#clock.clearTimeout(connection.timer)
    connection.timer = this.#clock.setTimeout(() => {
      this.#drop(connection)
      if (connection.transport.isOpen) connection.transport.close(1001, 'no heartbeat')
    }, this.#options.timeoutMs ?? DEFAULT_PRESENCE_TIMEOUT_MS)
  }

  #join(connection: Connection, room: string): void {
    if (connection.user === null || this.#options.sessionOf(room) === null) return
    connection.rooms.add(room)
    const members = this.#rooms.get(room) ?? new Set()
    this.#rooms.set(room, members)
    this.#change(room, () => members.add(connection))
  }

  #leave(connection: Connection, room: string): void {
    if (!connection.rooms.delete(room)) return
    this.#change(room, () => this.#rooms.get(room)?.delete(connection))
  }

  #drop(connection: Connection): void {
    this.#clock.clearTimeout(connection.timer)
    for (const room of [...connection.rooms]) this.#leave(connection, room)
  }

  /** Runs a change of a room, and tells the listener when the set of users changed. */
  #change(room: string, change: () => void): void {
    const before = this.#users(room).join('\n')
    change()
    const users = this.#users(room)
    const sessionId = this.#options.sessionOf(room)
    if (sessionId === null || users.join('\n') === before) return
    this.#options.changed(
      sessionId,
      users.map(id => ({ id, kind: 'user' })),
    )
  }

  /** The ids of the users in a room, sorted. */
  #users(room: string): string[] {
    const ids = new Set<string>()
    for (const connection of this.#rooms.get(room) ?? [])
      if (connection.user !== null) ids.add(connection.user)
    return [...ids].sort()
  }
}
