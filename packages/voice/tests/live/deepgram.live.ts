// Live: Deepgram streaming speech to text (ADR 0160). Needs DEEPGRAM_API_KEY and the network.
// The microphone sends one second of silence; the test checks the handshake, the PCM stream,
// KeepAlive and CloseStream against the real server.
import { describe, expect, it } from 'vitest'
import { FakePcmMicrophone } from '@foreman-ts/test-support'
import { deepgramLive } from '../../src/index.ts'

const key = process.env['DEEPGRAM_API_KEY']

describe('deepgramLive, live', () => {
  it('streams silence and closes with CloseStream', async () => {
    if (!key) throw new Error('Set DEEPGRAM_API_KEY to run the live Deepgram test')
    const microphone = new FakePcmMicrophone()
    const stt = deepgramLive({ apiKey: key, microphone, keepAliveMs: 200 })
    const session = await stt.listen({ language: 'en' })
    for (let i = 0; i < 10; i++) {
      microphone.say(new Int16Array(1600))
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    await expect(session.stop()).resolves.toBe('')
  })
})
