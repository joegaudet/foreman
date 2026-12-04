// Adapters that join a microphone or an output with a clip adapter: a Transcriber (cloud or
// local server) becomes a SpeechToText, and a Synthesizer becomes a TextToSpeech. The in-browser
// WASM option is a Transcriber with a loader hook.
import { Listeners } from './listeners'
import type {
  AudioPlayer,
  Microphone,
  SpeechToText,
  Synthesizer,
  TextToSpeech,
  Transcriber,
  Transcript,
} from './types'

/** Speech to text that records a clip, then sends it to a transcriber on stop. */
export function clipSpeechToText({
  microphone,
  transcriber,
}: {
  microphone: Microphone
  transcriber: Transcriber
}): SpeechToText {
  return {
    async listen(options = {}) {
      const recording = await microphone.record(
        options.signal ? { signal: options.signal } : undefined,
      )
      const listeners = new Listeners<Transcript>()
      return {
        amplitude: recording.amplitude,
        onTranscript: listener => listeners.add(listener),
        async stop() {
          const clip = await recording.stop()
          const text = await transcriber.transcribe(clip, options)
          listeners.emit({ text, final: true })
          return text
        },
        cancel: () => {
          listeners.clear()
          recording.cancel()
        },
      }
    },
  }
}

/** Text to speech that makes a clip with a synthesizer and plays it. */
export function clipTextToSpeech({
  synthesizer,
  player,
}: {
  synthesizer: Synthesizer
  player: AudioPlayer
}): TextToSpeech {
  return {
    async speak(text, options = {}) {
      const clip = await synthesizer.synthesize(text, options)
      return player.play(clip, options.signal ? { signal: options.signal } : undefined)
    },
  }
}

/** A speech model that runs in the browser (for example whisper.cpp built to WASM). */
export interface WasmSpeechModel {
  /** Mono samples at 16 kHz, from -1 to 1. */
  transcribe(samples: Float32Array, options?: { language?: string }): Promise<string>
}

export interface WasmTranscriberOptions {
  /**
   * The loader hook: loads the WASM module and the model weights, and gives the model. It
   * runs once, on the first clip. Foreman ships no WASM build; the host gives one.
   */
  load: () => Promise<WasmSpeechModel>
  /** Decodes a clip to mono samples at 16 kHz. The default uses an OfflineAudioContext. */
  decode?: (clip: Blob) => Promise<Float32Array>
}

async function decodeTo16k(clip: Blob): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, 1, 16000)
  const decoded = await context.decodeAudioData(await clip.arrayBuffer())
  const render = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000)
  const source = render.createBufferSource()
  source.buffer = decoded
  source.connect(render.destination)
  source.start()
  return (await render.startRendering()).getChannelData(0)
}

/** A Transcriber on a speech model in the browser, through a loader hook. */
export function wasmTranscriber({
  load,
  decode = decodeTo16k,
}: WasmTranscriberOptions): Transcriber {
  let model: Promise<WasmSpeechModel> | null = null
  return {
    async transcribe(audio, { language } = {}) {
      model ??= load()
      const samples = await decode(audio)
      return (await (await model).transcribe(samples, language ? { language } : {})).trim()
    },
  }
}
