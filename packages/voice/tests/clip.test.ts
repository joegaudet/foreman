import { describe, expect, it } from 'vitest'
import { FakeAmplitudeSource } from '../../test-support/src/index.ts'
import { clipSpeechToText, clipTextToSpeech, wasmTranscriber } from '../src/index.ts'
import type { AudioPlayer, Microphone, Synthesizer, Transcriber } from '../src/index.ts'

const clip = new Blob([new Uint8Array([1, 2])], { type: 'audio/webm' })

function fakeMicrophone() {
  const calls: string[] = []
  const amplitude = new FakeAmplitudeSource(0.5)
  const microphone: Microphone = {
    async record() {
      calls.push('record')
      return {
        amplitude,
        stop: async () => (calls.push('stop'), clip),
        cancel: () => calls.push('cancel'),
      }
    },
  }
  return { microphone, calls, amplitude }
}

describe('clipSpeechToText', () => {
  it('records a clip, sends it to the transcriber, and gives a final transcript', async () => {
    const { microphone, calls, amplitude } = fakeMicrophone()
    const got: Blob[] = []
    const transcriber: Transcriber = {
      transcribe: async (audio, options) => (got.push(audio), `text in ${options?.language}`),
    }
    const stt = clipSpeechToText({ microphone, transcriber })
    const session = await stt.listen({ language: 'fr' })
    expect(session.amplitude).toBe(amplitude)
    const seen: string[] = []
    session.onTranscript(t => seen.push(`${t.final}:${t.text}`))
    expect(await session.stop()).toBe('text in fr')
    expect(got).toEqual([clip])
    expect(seen).toEqual(['true:text in fr'])
    expect(calls).toEqual(['record', 'stop'])
  })

  it('cancels the recording', async () => {
    const { microphone, calls } = fakeMicrophone()
    const transcriber: Transcriber = { transcribe: async () => 'x' }
    const session = await clipSpeechToText({ microphone, transcriber }).listen()
    session.cancel()
    expect(calls).toEqual(['record', 'cancel'])
  })
})

describe('clipTextToSpeech', () => {
  it('makes a clip and plays it', async () => {
    const played: Blob[] = []
    const audio = new Blob(['x'], { type: 'audio/mpeg' })
    const synthesizer: Synthesizer = {
      synthesize: async (_text, options) => {
        expect(options?.voice).toBe('nova')
        return audio
      },
    }
    const amplitude = new FakeAmplitudeSource(0.3)
    const player: AudioPlayer = {
      play: async blob => (
        played.push(blob),
        { done: Promise.resolve(), stop: () => {}, amplitude }
      ),
    }
    const playback = await clipTextToSpeech({ synthesizer, player }).speak('Hi', { voice: 'nova' })
    await playback.done
    expect(played).toEqual([audio])
    expect(playback.amplitude).toBe(amplitude)
  })
})

describe('wasmTranscriber', () => {
  it('loads the model once, through the loader hook, and transcribes the samples', async () => {
    let loads = 0
    const transcriber = wasmTranscriber({
      load: async () => {
        loads += 1
        return { transcribe: async (samples: Float32Array) => `${samples.length} samples` }
      },
      decode: async () => new Float32Array(16000),
    })
    expect(await transcriber.transcribe(clip)).toBe('16000 samples')
    expect(await transcriber.transcribe(clip)).toBe('16000 samples')
    expect(loads).toBe(1)
  })
})
