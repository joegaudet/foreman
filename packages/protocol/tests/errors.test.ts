import { describe, expect, it } from 'vitest'
import { ERROR_CODES, errorDocument } from '../src/index.ts'

describe('JSON:API error objects', () => {
  it('names the error codes of the protocol', () => {
    expect(ERROR_CODES).toEqual({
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
    })
  })

  it('has a title for session-busy and budget-exceeded', () => {
    expect(errorDocument('session-busy').errors[0]).toEqual({
      status: '409',
      code: 'session-busy',
      title: 'Session busy',
    })
    expect(errorDocument('budget-exceeded').errors[0]?.title).toBe('Budget exceeded')
  })

  it('makes an error document with the status and the code', () => {
    expect(errorDocument('not-found', 'No session s9')).toEqual({
      errors: [{ status: '404', code: 'not-found', title: 'Not found', detail: 'No session s9' }],
    })
    expect(
      errorDocument('invalid', 'The title is too long', { pointer: '/data/attributes/title' }),
    ).toEqual({
      errors: [
        {
          status: '422',
          code: 'invalid',
          title: 'Invalid',
          detail: 'The title is too long',
          source: { pointer: '/data/attributes/title' },
        },
      ],
    })
  })
})
