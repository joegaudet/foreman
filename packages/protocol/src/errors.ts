// Errors of the HTTP API: JSON:API error objects. A 429 answer also has a `Retry-After` header
// with the number of seconds to wait (ADR 0009).

/** Each error code of the protocol, with its HTTP status. */
export const ERROR_CODES = {
  'bad-request': 400,
  unauthenticated: 401,
  forbidden: 403,
  'not-found': 404,
  conflict: 409,
  'session-busy': 409,
  'unsupported-media-type': 415,
  'unsupported-version': 400,
  invalid: 422,
  'rate-limited': 429,
  'budget-exceeded': 429,
} as const

export type ErrorCode = keyof typeof ERROR_CODES

const TITLES: Record<ErrorCode, string> = {
  'bad-request': 'Bad request',
  unauthenticated: 'Unauthenticated',
  forbidden: 'Forbidden',
  'not-found': 'Not found',
  conflict: 'Conflict',
  'session-busy': 'Session busy',
  'unsupported-media-type': 'Unsupported media type',
  'unsupported-version': 'Unsupported version',
  invalid: 'Invalid',
  'rate-limited': 'Rate limited',
  'budget-exceeded': 'Budget exceeded',
}

/** A JSON:API error object. */
export interface ErrorObject {
  status: string
  code: ErrorCode
  title: string
  detail?: string
  /** The field of the request that is wrong: a JSON pointer or a query parameter. */
  source?: { pointer?: string; parameter?: string; header?: string }
}

/** A JSON:API document with errors. */
export interface ErrorDocument {
  errors: ErrorObject[]
}

/** An error document with one error of `code`. */
export function errorDocument(
  code: ErrorCode,
  detail?: string,
  source?: ErrorObject['source'],
): ErrorDocument {
  const error: ErrorObject = { status: String(ERROR_CODES[code]), code, title: TITLES[code] }
  if (detail !== undefined) error.detail = detail
  if (source !== undefined) error.source = source
  return { errors: [error] }
}
