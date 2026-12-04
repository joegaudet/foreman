import { describe, expect, it } from 'vitest'
import { ACTIONS } from '@foreman-ts/server'
import type { Principal } from '@foreman-ts/server'
import { RESOURCE_TYPES } from '@foreman-ts/protocol'
import { BENCHDOG_ACTIONS, BENCHDOG_SUBJECTS, benchdogAuthorize } from '@foreman-ts/authz-benchdog'
import type { BenchdogActor, BenchdogAuthz, BenchdogSubject } from '@foreman-ts/authz-benchdog'

/** A fake Benchdog Authz: it records each question and allows the rules it has. */
class FakeAuthz implements BenchdogAuthz {
  readonly asked: [BenchdogActor, string, BenchdogSubject][] = []
  constructor(
    readonly rules: ((a: BenchdogActor, action: string, s: BenchdogSubject) => boolean)[] = [],
  ) {}
  can(actor: BenchdogActor, action: string, subject: BenchdogSubject) {
    this.asked.push([actor, action, subject])
    return this.rules.some(rule => rule(actor, action, subject))
  }
}

const alice: Principal = { id: 'alice', apiKey: 'k1', data: { roles: ['admin'], team: 'red' } }

describe('benchdogAuthorize', () => {
  it('asks Benchdog with the actor, the mapped action and the mapped subject', async () => {
    const authz = new FakeAuthz([() => true])
    const authorize = benchdogAuthorize(authz)
    expect(await authorize(alice, 'list', { type: 'session' })).toBe(true)
    expect(await authorize(alice, 'send', { type: 'session', id: 's1' })).toBe(true)
    expect(await authorize(alice, 'delete', { type: 'tool-call', id: 'c1' })).toBe(true)
    expect(authz.asked).toEqual([
      [
        { id: 'alice', roles: ['admin'], attributes: { roles: ['admin'], team: 'red' } },
        'read',
        { type: 'Session' },
      ],
      [expect.objectContaining({ id: 'alice' }), 'update', { type: 'Session', id: 's1' }],
      [expect.objectContaining({ id: 'alice' }), 'delete', { type: 'ToolCall', id: 'c1' }],
    ])
  })

  it('maps each Foreman action and each resource type by default', () => {
    expect(Object.keys(BENCHDOG_ACTIONS).sort()).toEqual([...ACTIONS].sort())
    expect(Object.keys(BENCHDOG_SUBJECTS).sort()).toEqual([...RESOURCE_TYPES].sort())
    expect(BENCHDOG_ACTIONS).toEqual({
      list: 'read',
      read: 'read',
      create: 'create',
      update: 'update',
      delete: 'delete',
      join: 'read',
      send: 'update',
    })
    expect(BENCHDOG_SUBJECTS['mcp-server']).toBe('McpServer')
  })

  it('refuses when Benchdog says no, and waits for a promise', async () => {
    const authz: BenchdogAuthz = { can: async (_actor, action) => action === 'read' }
    const authorize = benchdogAuthorize(authz)
    expect(await authorize(alice, 'read', { type: 'tool' })).toBe(true)
    expect(await authorize(alice, 'create', { type: 'tool' })).toBe(false)
  })

  it('takes a changed mapping, and refuses an action or a type mapped to null', async () => {
    const authz = new FakeAuthz([() => true])
    const authorize = benchdogAuthorize(authz, {
      actions: { join: 'join', delete: null },
      subjects: { session: 'foreman:session', budget: null },
      actor: principal => ({ id: `user:${principal.id}` }),
    })
    expect(await authorize(alice, 'join', { type: 'session', id: 's1' })).toBe(true)
    expect(await authorize(alice, 'delete', { type: 'tool', id: 't' })).toBe(false)
    expect(await authorize(alice, 'read', { type: 'budget' })).toBe(false)
    expect(authz.asked).toEqual([
      [{ id: 'user:alice' }, 'join', { type: 'foreman:session', id: 's1' }],
    ])
  })

  it('gives an actor with no roles when the principal data has none', async () => {
    const authz = new FakeAuthz([() => true])
    await benchdogAuthorize(authz)({ id: 'bob' }, 'read', { type: 'skill' })
    expect(authz.asked[0][0]).toEqual({ id: 'bob', roles: [], attributes: {} })
  })

  it('refuses when Benchdog throws, and reports the error', async () => {
    const errors: unknown[] = []
    const authorize = benchdogAuthorize(
      {
        can: () => {
          throw new Error('down')
        },
      },
      { onError: error => errors.push(error) },
    )
    expect(await authorize(alice, 'read', { type: 'tool' })).toBe(false)
    expect(errors).toEqual([new Error('down')])
  })
})
