// Live: OpenAI Realtime over a WebSocket (ADR 0036, ADR 0163). Needs OPENAI_API_KEY and the
// network. Node has no RTCPeerConnection, so the WebRTC adapter needs a browser; this test
// checks the event formats that both transports share.
import { describe, expect, it } from 'vitest'
import { openAIRealtime } from '../../src/index.ts'
import type { RealtimeEvent } from '../../src/index.ts'

const key = process.env['OPENAI_API_KEY']

describe('openAIRealtime, live', () => {
  it('answers a text message with audio, a transcript and response-done', async () => {
    if (!key) throw new Error('Set OPENAI_API_KEY to run the live realtime test')
    const session = await openAIRealtime({ apiKey: key }).connect()
    const events: RealtimeEvent[] = []
    const done = new Promise<void>((resolve, reject) =>
      session.on(event => {
        events.push(event)
        if (event.type === 'response-done') resolve()
        if (event.type === 'error') reject(new Error(event.message))
      }),
    )
    session.sendText('Say the word "hello".')
    await done
    session.close()
    const types = new Set(events.map(event => event.type))
    expect(types.has('audio')).toBe(true)
    expect(types.has('transcript')).toBe(true)
  })
})
