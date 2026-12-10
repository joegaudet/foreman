import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { MemoryVaultStore, Vault, VaultError } from '../src/index.ts'
import type { KeyWrapper } from '../src/index.ts'

const key = randomBytes(32)

describe('Vault', () => {
  it('keeps a secret encrypted and gives it back', async () => {
    const store = new MemoryVaultStore()
    const vault = new Vault({ key, store })
    await vault.put('anthropic', 'sk-ant-secret')
    expect(await vault.reveal('anthropic')).toBe('sk-ant-secret')
    expect(await vault.has('anthropic')).toBe(true)
    expect(await vault.list()).toEqual(['anthropic'])
    const sealed = await store.get('anthropic')
    expect(sealed).not.toBeNull()
    expect(sealed).not.toContain('sk-ant-secret')
    expect(JSON.parse(sealed ?? '{}')).toMatchObject({ v: 1, alg: 'A256GCM' })
  })

  it('gives null for a secret that it does not have', async () => {
    expect(await new Vault({ key }).reveal('missing')).toBeNull()
  })

  it('uses a new IV for each secret', async () => {
    const store = new MemoryVaultStore()
    const vault = new Vault({ key, store })
    await vault.put('a', 'same')
    await vault.put('b', 'same')
    expect(await store.get('a')).not.toBe(await store.get('b'))
  })

  it('refuses a sealed value that was changed', async () => {
    const store = new MemoryVaultStore()
    const vault = new Vault({ key, store })
    await vault.put('a', 'secret')
    const sealed = JSON.parse((await store.get('a')) ?? '{}') as { data: string }
    const bytes = Buffer.from(sealed.data, 'base64')
    bytes[0] = (bytes[0] ?? 0) ^ 1
    await store.set('a', JSON.stringify({ ...sealed, data: bytes.toString('base64') }))
    await expect(vault.reveal('a')).rejects.toBeInstanceOf(VaultError)
  })

  it('refuses a sealed value that was moved to another name', async () => {
    const store = new MemoryVaultStore()
    const vault = new Vault({ key, store })
    await vault.put('a', 'secret')
    await store.set('b', (await store.get('a')) ?? '')
    await expect(vault.reveal('b')).rejects.toBeInstanceOf(VaultError)
  })

  it('refuses a secret that another key sealed', async () => {
    const store = new MemoryVaultStore()
    await new Vault({ key, store }).put('a', 'secret')
    await expect(new Vault({ key: randomBytes(32), store }).reveal('a')).rejects.toBeInstanceOf(
      VaultError,
    )
  })

  it('needs a key of 32 bytes', () => {
    expect(() => new Vault({ key: randomBytes(16) })).toThrow(VaultError)
  })

  it('wraps each data key with the KMS hook of the host', async () => {
    const wrapped: string[] = []
    const kms: KeyWrapper = {
      async wrap(dataKey) {
        const text = Buffer.from(dataKey).toString('base64')
        wrapped.push(text)
        return `kms:${text}`
      },
      async unwrap(text) {
        return Buffer.from(text.replace(/^kms:/, ''), 'base64')
      },
    }
    const vault = new Vault({ kms })
    await vault.put('a', 'secret')
    expect(wrapped).toHaveLength(1)
    expect(await vault.reveal('a')).toBe('secret')
  })

  it('resolves a credential reference', async () => {
    const vault = new Vault({ key, env: { OPENAI_API_KEY: 'sk-env' } })
    await vault.put('anthropic', 'sk-ant')
    expect(await vault.resolve('vault:anthropic')).toBe('sk-ant')
    expect(await vault.resolve('env:OPENAI_API_KEY')).toBe('sk-env')
    expect(await vault.resolve('vault:missing')).toBeNull()
    await expect(vault.resolve('kv:other')).rejects.toBeInstanceOf(VaultError)
  })

  it('deletes a secret', async () => {
    const vault = new Vault({ key })
    await vault.put('a', 'secret')
    expect(await vault.delete('a')).toBe(true)
    expect(await vault.reveal('a')).toBeNull()
  })
})
