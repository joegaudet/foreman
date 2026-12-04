import { describe, expect, it } from 'vitest'
import { InvalidSkillError, SkillStoreError } from '@foreman-ts/skills'
import { skillStoreContract } from '@foreman-ts/skills/contract'
import { HTTP_SKILL_FIELDS, httpSkillStore } from '../src/index.ts'
import { fakeRegistry } from './fake-registry.ts'

const base = 'https://registry.test/api'

describe('httpSkillStore', () => {
  for (const c of skillStoreContract({
    writable: true,
    versions: false,
    async create(seed) {
      const registry = fakeRegistry({ pageSize: 2 })
      const store = httpSkillStore({ baseUrl: base, fetch: registry.fetch })
      for (const skill of seed) await store.put(skill)
      return store
    },
  })) {
    it(c.name, c.run)
  }

  it('keeps only the fields of the skill resource, and reports the others', async () => {
    const registry = fakeRegistry()
    const store = httpSkillStore({ baseUrl: base, fetch: registry.fetch })
    expect(store.capabilities.fields).toEqual(HTTP_SKILL_FIELDS)
    const result = await store.put({
      name: 'a',
      description: 'A.',
      license: 'MIT',
      model: { prefer: ['x'] },
      tools: ['t'],
      pinned: true,
      body: 'B',
      files: { 'x.md': 'X' },
    })
    expect(result.lost).toEqual(['license', 'model', 'files'])
    expect(result.skill).toEqual({
      name: 'a',
      description: 'A.',
      tools: ['t'],
      pinned: true,
      body: 'B',
    })
    expect([...registry.rows.values()][0]?.attributes).toEqual({
      enabled: true,
      name: 'a',
      description: 'A.',
      body: 'B',
      tools: ['t'],
      triggers: [],
      pinned: true,
      version: 1,
    })
  })

  it('uses the version of the server, and makes no request for the same content', async () => {
    const registry = fakeRegistry()
    const store = httpSkillStore({ baseUrl: base, fetch: registry.fetch })
    await store.put({ name: 'a', description: 'A.', body: 'One.' })
    const second = await store.put({ name: 'a', description: 'A.', body: 'Two.' })
    expect(second.version).toBe(2)
    registry.requests.length = 0
    const same = await store.put({ name: 'a', description: 'A.', body: 'Two.' })
    expect(same.version).toBe(2)
    expect(registry.requests.filter(line => !line.startsWith('GET'))).toEqual([])
    expect(await store.get('a', { version: 2 })).toMatchObject({ version: 2 })
    expect(await store.get('a', { version: 1 })).toBeUndefined()
  })

  it('sends the headers of the options, and follows the next links', async () => {
    const registry = fakeRegistry({ pageSize: 1 })
    const store = httpSkillStore({
      baseUrl: base,
      fetch: registry.fetch,
      headers: { authorization: 'Bearer good' },
    })
    await store.put({ name: 'a', description: 'A.', body: '' })
    await store.put({ name: 'b', description: 'B.', body: '' })
    registry.requests.length = 0
    expect((await store.list()).map(item => item.name)).toEqual(['a', 'b'])
    expect(registry.requests).toEqual([
      'GET /api/foreman/skills',
      'GET /api/foreman/skills?page[offset]=1',
    ])
  })

  it('uses the time of the answer when the server gives no updatedAt', async () => {
    const registry = fakeRegistry({ updatedAtMeta: false })
    const store = httpSkillStore({ baseUrl: base, fetch: registry.fetch })
    const stored = await store.put({ name: 'a', description: 'A.', body: '' })
    expect(Number.isNaN(Date.parse(stored.updatedAt))).toBe(false)
  })

  it('throws SkillStoreError with the error titles of the server', async () => {
    const registry = fakeRegistry()
    const store = httpSkillStore({
      baseUrl: base,
      fetch: registry.fetch,
      headers: { authorization: 'Bearer bad' },
    })
    await expect(store.list()).rejects.toThrow(SkillStoreError)
    await expect(store.list()).rejects.toThrow('401: Not signed in')
  })

  it('throws SkillStoreError when fetch fails, and InvalidSkillError before a request', async () => {
    const failing = async () => {
      throw new TypeError('network down')
    }
    const store = httpSkillStore({ baseUrl: base, fetch: failing })
    await expect(store.list()).rejects.toThrow(SkillStoreError)
    await expect(store.put({ name: 'Bad', description: '', body: '' })).rejects.toThrow(
      InvalidSkillError,
    )
  })
})
