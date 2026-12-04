// The format of a conformance case. Each case is a JSON file in `cases/`, so the Node, Ruby and
// Python runners read the same cases (README.md has the full format).

/**
 * The parts of the HTTP API (docs/protocol.md). Each case covers one or more. The session
 * events go over Dovetail, so the event fixture (`fixtures/events.json`) covers them.
 */
export const PARTS = ['version', 'auth', 'errors', 'rate-limits', 'resources'] as const
export type Part = (typeof PARTS)[number]

export const METHODS = ['GET', 'POST', 'PATCH', 'DELETE'] as const
export type Method = (typeof METHODS)[number]

/**
 * The token of a request: the valid token (the default), no token, a token that the server
 * refuses, or the token of a user with no requests left (README.md, "The server under test").
 */
export const AUTHS = ['valid', 'none', 'invalid', 'limited'] as const
export type Auth = (typeof AUTHS)[number]

export interface CaseRequest {
  method: Method
  /** The path, with `${name}` for a value that an earlier step captured. */
  path: string
  auth?: Auth
  headers?: Record<string, string>
  body?: unknown
}

export interface CaseExpectation {
  status: number
  /** Header names in lower case. The values can have placeholders (README.md). */
  headers?: Record<string, string>
  body?: unknown
}

export interface CaseStep {
  /**
   * True to send the request again, with a pause, until the answer matches or the runner has
   * tried `POLL_TRIES` times. A step waits so for the work of the server that goes on after an
   * answer, as an agent turn.
   */
  poll?: boolean
  request: CaseRequest
  expect: CaseExpectation
}

export interface ConformanceCase {
  id: string
  title: string
  covers: Part[]
  steps: CaseStep[]
}

/** The servers of the gate. Each one has a list of cases that it does not pass yet (ADR 0100). */
export const SERVERS = ['node', 'rails', 'fastapi'] as const
export type Server = (typeof SERVERS)[number]
