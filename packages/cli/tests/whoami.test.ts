import { describe, expect, it } from 'vitest'
import { run, testServer } from './helpers.ts'

describe('foreman whoami', () => {
  it('shows the id of the user of the token', async () => {
    const server = testServer()
    const result = await run(server, ['whoami'])
    expect(result).toEqual({ code: 0, stdout: 'joe\n', stderr: '' })
    server.close()
  })

  it('fails with a token that the server refuses', async () => {
    const server = testServer()
    const result = await run(server, ['whoami', '--token', 'wrong'])
    expect(result.code).toBe(1)
    expect(result.stderr).toContain('401')
    server.close()
  })
})
