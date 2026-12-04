// The foreman binary: it runs the program on the arguments of the process and sets the exit code.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BASE_URL, TOKEN, fetchOf, testServer } from './helpers.ts'

/** Runs `src/bin.ts` with `args`, and gives the exit code and the output. */
async function bin(args: string[]) {
  let stdout = ''
  let stderr = ''
  vi.spyOn(process.stdout, 'write').mockImplementation(text => {
    stdout += String(text)
    return true
  })
  vi.spyOn(process.stderr, 'write').mockImplementation(text => {
    stderr += String(text)
    return true
  })
  vi.spyOn(process, 'argv', 'get').mockReturnValue(['node', 'foreman', ...args])
  vi.resetModules()
  await import('../src/bin.ts')
  const code = process.exitCode
  process.exitCode = undefined
  vi.restoreAllMocks()
  return { code, stdout, stderr }
}

describe('the foreman binary', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('runs a command on the process, with the server of FOREMAN_URL', async () => {
    const server = testServer()
    vi.stubEnv('FOREMAN_URL', BASE_URL)
    vi.stubEnv('FOREMAN_TOKEN', TOKEN)
    vi.stubGlobal('fetch', fetchOf(server))
    expect(await bin(['whoami'])).toEqual({ code: 0, stdout: 'joe\n', stderr: '' })
    server.close()
  })

  it('sets a non-zero exit code for an unknown command', async () => {
    const result = await bin(['nothing'])
    expect(result.code).not.toBe(0)
    expect(result.stderr).toContain('nothing')
  })
})
