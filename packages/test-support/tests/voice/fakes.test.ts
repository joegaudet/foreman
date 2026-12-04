import { describe, expect, it } from 'vitest'
import {
  FakeAmplitudeSource,
  FakeSpeechToText,
  FakeTextToSpeech,
  FakeWebSocket,
  ManualFrames,
  RECORDED_PHRASE,
} from '../../src/index.ts'

describe('FakeAmplitudeSource', () => {
  it('gives the level that the test sets, as bands and as a wave', () => {
    const source = new FakeAmplitudeSource(0.25)
    expect(source.level()).toBe(0.25)
    source.set(0.8)
    expect(source.level()).toBe(0.8)
    expect(source.bands(3)).toEqual([0.8, 0.8, 0.8])
    expect(source.waveform(4)).toHaveLength(4)
    expect(Math.max(...source.waveform(8).map(Math.abs))).toBeLessThanOrEqual(0.8)
  })

  it('plays a script of levels, one for each read', () => {
    const source = new FakeAmplitudeSource()
    source.script([0.1, 0.5])
    expect([source.level(), source.level(), source.level()]).toEqual([0.1, 0.5, 0.5])
  })
})

describe('ManualFrames', () => {
  it('runs the frames that wait when the test ticks, and not the cancelled ones', () => {
    const frames = new ManualFrames()
    const runs: number[] = []
    frames.request(time => runs.push(time))
    const id = frames.request(() => runs.push(-1))
    frames.cancel(id)
    expect(frames.pending).toBe(1)
    frames.tick(16)
    expect(runs).toEqual([16])
    expect(frames.pending).toBe(0)
  })
})

describe('FakeSpeechToText', () => {
  it('gives the recorded partial results, then the final text on stop', async () => {
    const stt = new FakeSpeechToText()
    const session = await stt.listen()
    const seen: string[] = []
    session.onTranscript(t => seen.push(`${t.final ? 'final' : 'partial'}: ${t.text}`))
    expect(await session.stop()).toBe(RECORDED_PHRASE)
    expect(seen.at(-1)).toBe(`final: ${RECORDED_PHRASE}`)
    expect(seen.length).toBe(3)
    expect(stt.listens).toBe(1)
  })

  it('fails to listen with the error of the test', async () => {
    const stt = new FakeSpeechToText({ error: 'No microphone' })
    await expect(stt.listen()).rejects.toThrow('No microphone')
  })
})

describe('FakeTextToSpeech', () => {
  it('records each text, and ends when the test says so', async () => {
    const tts = new FakeTextToSpeech({ autoFinish: false })
    const playback = await tts.speak('Hello', { voice: 'nova' })
    expect(tts.spoken).toEqual([{ text: 'Hello', voice: 'nova' }])
    let done = false
    void playback.done.then(() => (done = true))
    await Promise.resolve()
    expect(done).toBe(false)
    tts.finish()
    await playback.done
    expect(done).toBe(true)
  })

  it('ends at once with autoFinish, and stop ends a playback', async () => {
    const tts = new FakeTextToSpeech()
    await (
      await tts.speak('Hi')
    ).done
    const held = new FakeTextToSpeech({ autoFinish: false })
    const playback = await held.speak('Hi')
    playback.stop()
    await playback.done
    expect(held.stopped).toBe(1)
  })
})

describe('FakeWebSocket', () => {
  it('keeps the sockets that the factory makes, and what each one sends', async () => {
    const sockets = FakeWebSocket.sockets()
    const socket = sockets.factory('wss://example.test/x', ['realtime'])
    expect(sockets.last?.url).toBe('wss://example.test/x')
    expect(sockets.last?.protocols).toEqual(['realtime'])
    const seen: string[] = []
    socket.addEventListener('open', () => seen.push('open'))
    socket.addEventListener('message', event => seen.push(String(event.data)))
    socket.addEventListener('close', () => seen.push('close'))
    sockets.last?.open()
    socket.send('{"a":1}')
    sockets.last?.receive({ b: 2 })
    socket.close()
    expect(seen).toEqual(['open', '{"b":2}', 'close'])
    expect(sockets.last?.sentJson()).toEqual([{ a: 1 }])
    expect(socket.readyState).toBe(3)
  })
})
