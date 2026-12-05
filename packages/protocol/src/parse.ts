// parseEvent: the trust boundary of the session events (ADR 0009). Each server, each client
// and each transport calls it on every event that arrives, before the event goes anywhere
// else. It returns a new event with only the fields of the protocol.
import { CLIENT_EVENT_TYPES, NOTIFICATION_KINDS, SERVER_EVENT_TYPES } from './events'
import type { NotificationEvent, SessionEvent, ToolResumeEvent } from './events'
import type { JsonObject, JsonValue } from './json'
import { MACHINE_NAMES, MAX_NAME_LENGTH, checkMachineEvent } from './machines'
import type { MachineName } from './machines'

/** The limits that parseEvent applies. */
export interface Limits {
  /** The maximum size of an event as JSON text, in UTF-8 bytes. */
  maxEventBytes: number
  /** The maximum length of a name: an id, a tool name or a code. */
  maxNameLength: number
  /** The maximum depth of nested JSON objects and arrays. */
  maxDepth: number
}

export const DEFAULT_LIMITS: Limits = Object.freeze({
  maxEventBytes: 1024 * 1024,
  maxNameLength: MAX_NAME_LENGTH,
  maxDepth: 32,
})

export interface ParseOptions {
  /** The side that sent the event. An event type of the other side is invalid. */
  from?: 'client' | 'server'
  limits?: Partial<Limits>
}

export interface ParseError {
  code: 'invalid-event' | 'too-large'
  /** The path of the wrong field, as `members[0].kind`. Empty for the event itself. */
  path: string
  message: string
}

export type ParseResult = { ok: true; event: SessionEvent } | { ok: false; error: ParseError }

class Failure extends Error {
  constructor(
    readonly code: ParseError['code'],
    readonly path: string,
    message: string,
  ) {
    super(message)
  }
}

const join = (path: string, key: string | number) =>
  typeof key === 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/

const isRecord = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

/** Sets an own field. A `__proto__` key stays a field and does not change the prototype. */
function define(target: Record<string, unknown>, key: string, value: unknown) {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  })
}

/** The checks of one event, with the limits and the path of each field. */
class Checker {
  constructor(readonly limits: Limits) {}

  fail(path: string, message: string, code: ParseError['code'] = 'invalid-event'): never {
    throw new Failure(code, path, message)
  }

  object(value: unknown, path: string): Record<string, unknown> {
    if (!isRecord(value)) this.fail(path, 'must be an object')
    return value
  }

  /** An own field of `source`. A field that the object inherits is not read. */
  field(source: Record<string, unknown>, key: string): unknown {
    return Object.hasOwn(source, key) ? source[key] : undefined
  }

  string(value: unknown, path: string): string {
    if (typeof value !== 'string') this.fail(path, 'must be a string')
    return value
  }

  name(value: unknown, path: string): string {
    if (typeof value !== 'string' || value.length === 0 || value.length > this.limits.maxNameLength)
      this.fail(path, 'must be a name')
    return value
  }

  oneOf<T extends string>(value: unknown, choices: readonly T[], path: string): T {
    if (typeof value !== 'string' || !(choices as readonly string[]).includes(value))
      this.fail(path, `must be one of ${choices.join(', ')}`)
    return value as T
  }

  /** A copy of a JSON value, within the depth limit. */
  json(value: unknown, path: string, depth: number): JsonValue {
    if (depth > this.limits.maxDepth)
      this.fail(path, `is nested deeper than ${this.limits.maxDepth} levels`)
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) this.fail(path, 'must be JSON data')
      return value
    }
    if (Array.isArray(value))
      return value.map((item, index) => this.json(item, join(path, index), depth + 1))
    if (isRecord(value)) return this.jsonObject(value, path, depth)
    return this.fail(path, 'must be JSON data')
  }

  jsonObject(value: unknown, path: string, depth: number): JsonObject {
    const source = this.object(value, path)
    const copy: JsonObject = {}
    for (const key of Object.keys(source))
      define(copy, key, this.json(source[key], join(path, key), depth + 1))
    return copy
  }
}

const ALL_TYPES: readonly string[] = [...SERVER_EVENT_TYPES, ...CLIENT_EVENT_TYPES]
const CLIENT_TYPES: readonly string[] = CLIENT_EVENT_TYPES

function check(c: Checker, input: unknown, from: ParseOptions['from']): SessionEvent {
  const source = c.object(input, '')
  const get = (key: string) => c.field(source, key)
  if (get('v') !== 1) c.fail('v', 'must be 1')
  const type = get('type')
  if (typeof type !== 'string' || !ALL_TYPES.includes(type)) c.fail('type', 'is not an event type')
  if (from === 'client' && !CLIENT_TYPES.includes(type))
    c.fail('type', `a client cannot send ${type}`)
  if (from === 'server' && CLIENT_TYPES.includes(type))
    c.fail('type', `the server cannot send ${type}`)
  const session = c.name(get('session'), 'session')
  const seq = get('seq')
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0)
    c.fail('seq', 'must be a whole number, 0 or more')
  const at = get('at')
  if (typeof at !== 'string' || !ISO_TIME.test(at) || Number.isNaN(Date.parse(at)))
    c.fail('at', 'must be an ISO 8601 time')
  const envelope = { v: 1 as const, session, seq, at }

  switch (type) {
    case 'token.delta':
      return {
        ...envelope,
        type,
        turn: c.name(get('turn'), 'turn'),
        message: c.name(get('message'), 'message'),
        text: c.string(get('text'), 'text'),
      }
    case 'machine': {
      const machine: MachineName = c.oneOf(get('machine'), MACHINE_NAMES, 'machine')
      const id = c.name(get('id'), 'id')
      const event = c.name(get('event'), 'event')
      const rawArgs = get('args')
      if (!Array.isArray(rawArgs)) c.fail('args', 'must be a list')
      const args = rawArgs.map((arg, index) => c.json(arg, `args[${index}]`, 2))
      const problem = checkMachineEvent(machine, event, args)
      if (problem !== null) {
        if (problem.startsWith(`${machine} has no event`)) c.fail('event', problem)
        const argument = /^(args\[\d+\]) (.*)$/.exec(problem)
        if (argument) c.fail(argument[1], argument[2])
        c.fail('args', problem)
      }
      // checkMachineEvent checked the name of the event against the machine.
      return { ...envelope, type, machine, id, event, args } as SessionEvent
    }
    case 'tool.call':
      return {
        ...envelope,
        type,
        toolCall: c.name(get('toolCall'), 'toolCall'),
        turn: c.name(get('turn'), 'turn'),
        name: c.name(get('name'), 'name'),
        arguments: c.jsonObject(get('arguments'), 'arguments', 2),
      }
    case 'tool.result': {
      const toolCall = c.name(get('toolCall'), 'toolCall')
      const ok = get('ok')
      if (ok === true) {
        if (!Object.hasOwn(source, 'result')) c.fail('result', 'must be JSON data')
        return { ...envelope, type, toolCall, ok, result: c.json(get('result'), 'result', 2) }
      }
      if (ok !== false) c.fail('ok', 'must be true or false')
      const error = c.object(get('error'), 'error')
      const message = c.string(c.field(error, 'message'), 'error.message')
      const code = c.field(error, 'code')
      return {
        ...envelope,
        type,
        toolCall,
        ok,
        error: code === undefined ? { message } : { message, code: c.name(code, 'error.code') },
      }
    }
    case 'presence': {
      const members = get('members')
      if (!Array.isArray(members)) c.fail('members', 'must be a list')
      const holder = get('holder')
      return {
        ...envelope,
        type,
        members: members.map((value, index) => {
          const path = `members[${index}]`
          const member = c.object(value, path)
          const id = c.name(c.field(member, 'id'), `${path}.id`)
          const kind = c.oneOf(c.field(member, 'kind'), ['user', 'agent'] as const, `${path}.kind`)
          const name = c.field(member, 'name')
          return name === undefined
            ? { id, kind }
            : { id, kind, name: c.string(name, `${path}.name`) }
        }),
        holder: holder === null ? null : c.name(holder, 'holder'),
      }
    }
    case 'notification': {
      const event: NotificationEvent = {
        ...envelope,
        type,
        kind: c.oneOf(get('kind'), NOTIFICATION_KINDS, 'kind'),
        title: c.string(get('title'), 'title'),
      }
      const turn = get('turn')
      const toolCall = get('toolCall')
      if (turn !== undefined) event.turn = c.name(turn, 'turn')
      if (toolCall !== undefined) event.toolCall = c.name(toolCall, 'toolCall')
      return event
    }
    case 'tool.resume': {
      const approved = get('approved')
      if (typeof approved !== 'boolean') c.fail('approved', 'must be a boolean')
      const event: ToolResumeEvent = {
        ...envelope,
        type,
        toolCall: c.name(get('toolCall'), 'toolCall'),
        turn: c.name(get('turn'), 'turn'),
        approval: c.name(get('approval'), 'approval'),
        approved,
      }
      const reason = get('reason')
      if (reason !== undefined) event.reason = c.string(reason, 'reason')
      return event
    }
    default:
      return {
        ...envelope,
        type: 'error',
        code: c.name(get('code'), 'code'),
        message: c.string(get('message'), 'message'),
      }
  }
}

/**
 * Checks an event that arrived, as JSON text or as a parsed value. Returns a new event with
 * only the fields of the protocol, or the first problem.
 */
export function parseEvent(input: unknown, options: ParseOptions = {}): ParseResult {
  const limits: Limits = { ...DEFAULT_LIMITS, ...options.limits }
  const c = new Checker(limits)
  try {
    let value = input
    if (typeof input === 'string') {
      if (new TextEncoder().encode(input).length > limits.maxEventBytes)
        c.fail('', `is larger than ${limits.maxEventBytes} bytes`, 'too-large')
      try {
        value = JSON.parse(input) as unknown
      } catch {
        c.fail('', 'is not JSON')
      }
    }
    const event = check(c, value, options.from)
    if (typeof input !== 'string') {
      const bytes = new TextEncoder().encode(JSON.stringify(event)).length
      if (bytes > limits.maxEventBytes)
        c.fail('', `is larger than ${limits.maxEventBytes} bytes`, 'too-large')
    }
    return { ok: true, event }
  } catch (error) {
    if (error instanceof Failure)
      return { ok: false, error: { code: error.code, path: error.path, message: error.message } }
    throw error
  }
}
