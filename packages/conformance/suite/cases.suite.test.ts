// `pnpm conformance`. Milestone M3 adds the run against the Node server, and M8 the runs
// against the Rails gem and the FastAPI package. Until then, the suite checks that each case is
// a valid script of the protocol: each request is an operation of the OpenAPI document, each
// expected status is an answer of that operation, and each error body has a code of the
// protocol with its status.
import { describe, expect, it } from 'vitest'
import { ERROR_CODES, MEDIA_TYPE, RESOURCES, openapiDocument } from '@foreman-ts/protocol'
import type { ErrorCode } from '@foreman-ts/protocol'
import { PARTS, loadAllCases } from '../src/index.ts'

const doc = openapiDocument()
// Each case, also the cases that a server has pending: each one must be a valid script.
const cases = loadAllCases()

/** The OpenAPI path template of a request path: `/foreman/sessions/${s}` is `/foreman/sessions/{id}`. */
function template(path: string): string | undefined {
  const bare = path.split('?')[0] ?? path
  return Object.keys(doc.paths).find(candidate =>
    new RegExp(`^${candidate.replace(/\{id\}/g, '[^/]+')}$`).test(bare),
  )
}

describe('the conformance cases', () => {
  it('cover each part of the protocol', () => {
    const covered = new Set(cases.flatMap(c => c.covers))
    expect([...covered].sort()).toEqual([...PARTS].sort())
  })

  for (const c of cases) {
    it(`${c.id}: ${c.title}`, () => {
      for (const [index, step] of c.steps.entries()) {
        const where = `${c.id} step ${index}`
        const path = template(step.request.path)
        expect(path, `${where}: no OpenAPI path for ${step.request.path}`).toBeDefined()
        const operation = doc.paths[path ?? '']?.[step.request.method.toLowerCase()] as
          { responses: Record<string, unknown> } | undefined
        expect(operation, `${where}: no ${step.request.method} operation`).toBeDefined()
        expect(Object.keys(operation?.responses ?? {}), where).toContain(String(step.expect.status))

        const body = step.expect.body as
          { errors?: { code?: string; status?: string }[] } | undefined
        for (const error of body?.errors ?? []) {
          const code = error.code as ErrorCode
          expect(Object.keys(ERROR_CODES), where).toContain(code)
          expect(error.status, where).toBe(String(ERROR_CODES[code]))
          expect(step.expect.status, where).toBe(ERROR_CODES[code])
        }

        const sent = step.request.body as { data?: { type?: string } } | undefined
        if (sent?.data?.type !== undefined) {
          expect(Object.keys(RESOURCES), where).toContain(sent.data.type)
          const isJson =
            step.request.headers?.['content-type'] === undefined ||
            step.request.headers['content-type'] === MEDIA_TYPE
          expect(isJson || step.expect.status === 415, where).toBe(true)
        }
      }
    })
  }
})
