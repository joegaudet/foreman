import { describe, expect, it } from 'vitest'
import { listen } from '../src/index.ts'
import { testServer } from './helpers.ts'

describe('listen', () => {
  it('serves the app on Node, on a free port of the loopback interface', async () => {
    const server = testServer()
    const listening = await listen(server, { port: 0, hostname: '127.0.0.1' })
    try {
      expect(listening.url).toBe(`http://127.0.0.1:${listening.port}`)
      const response = await fetch(`${listening.url}/foreman/version`)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ versions: [1] })
    } finally {
      await listening.close()
    }
  })
})
