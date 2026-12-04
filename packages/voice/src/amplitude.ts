// The amplitude sources (ADR 0005). The SpeechIndicator reads one on each animation frame: the
// level, the frequency bands (the bars preset) and the wave (the waveform preset). A Web Audio
// AnalyserNode is the usual source, for the microphone and for the output.

/** The live loudness of a microphone or of an output. */
export interface AmplitudeSource {
  /** The loudness now, from 0 (silence) to 1. */
  level(): number
  /** `count` frequency bands, from low to high, each from 0 to 1. */
  bands(count: number): number[]
  /** `count` samples of the wave now, each from -1 to 1. */
  waveform(count: number): number[]
}

/** The members of a Web Audio AnalyserNode that the source uses. */
export interface AnalyserLike {
  fftSize: number
  readonly frequencyBinCount: number
  getByteTimeDomainData(array: Uint8Array<ArrayBuffer>): void
  getByteFrequencyData(array: Uint8Array<ArrayBuffer>): void
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** An amplitude source on an analyser. */
export function analyserAmplitude(analyser: AnalyserLike): AmplitudeSource {
  const time = new Uint8Array(analyser.fftSize)
  const frequency = new Uint8Array(analyser.frequencyBinCount)
  const samples = () => {
    analyser.getByteTimeDomainData(time)
    return Array.from(time, byte => (byte - 128) / 128)
  }
  return {
    level() {
      const wave = samples()
      if (wave.length === 0) return 0
      const sum = wave.reduce((total, sample) => total + sample * sample, 0)
      return clamp(Math.sqrt(sum / wave.length))
    },
    bands(count) {
      analyser.getByteFrequencyData(frequency)
      const size = Math.max(1, Math.floor(frequency.length / count))
      return Array.from({ length: count }, (_, band) => {
        const bins = frequency.slice(band * size, band * size + size)
        if (bins.length === 0) return 0
        return clamp(bins.reduce((total, bin) => total + bin, 0) / bins.length / 255)
      })
    },
    waveform(count) {
      const wave = samples()
      if (wave.length === 0) return Array.from({ length: count }, () => 0)
      return Array.from({ length: count }, (_, index) =>
        Math.max(-1, Math.min(1, wave[Math.floor((index * wave.length) / count)] ?? 0)),
      )
    },
  }
}

/** A source that is always silent. */
export const silentAmplitude: AmplitudeSource = {
  level: () => 0,
  bands: count => Array.from({ length: count }, () => 0),
  waveform: count => Array.from({ length: count }, () => 0),
}

/**
 * A source that reads the source that `pick` gives now. The voice session uses it: the
 * microphone while it listens, the output while it speaks.
 */
export function switchAmplitude(pick: () => AmplitudeSource): AmplitudeSource {
  return {
    level: () => pick().level(),
    bands: count => pick().bands(count),
    waveform: count => pick().waveform(count),
  }
}

export interface PulseOptions {
  /** The time for a pulse to go down to 0, in milliseconds. The default is 250. */
  decayMs?: number
  /** The clock, in milliseconds. The default is `performance.now`. */
  now?: () => number
}

/**
 * A source that goes up on each `pulse` and goes down in time. It is for an output that Web
 * Audio cannot read, such as the speech synthesis of the browser (one pulse for each word).
 */
export class PulseAmplitude implements AmplitudeSource {
  #peak = 0
  #at = 0
  readonly #decayMs: number
  readonly #now: () => number

  constructor({ decayMs = 250, now = () => performance.now() }: PulseOptions = {}) {
    this.#decayMs = decayMs
    this.#now = now
  }

  pulse(level = 0.8): void {
    this.#peak = clamp(level)
    this.#at = this.#now()
  }

  level(): number {
    const age = this.#now() - this.#at
    return clamp(this.#peak * (1 - age / this.#decayMs))
  }

  bands(count: number): number[] {
    const level = this.level()
    return Array.from({ length: count }, (_, band) => clamp(level * (1 - band / (count + 1))))
  }

  waveform(count: number): number[] {
    const level = this.level()
    return Array.from(
      { length: count },
      (_, index) => Math.sin((index / Math.max(1, count)) * Math.PI * 4) * level,
    )
  }
}

/** The members of a Web Audio AudioContext that `mediaStreamAmplitude` uses. */
export interface AnalyserContext {
  createAnalyser(): AnalyserLike & { smoothingTimeConstant: number }
  createMediaStreamSource(stream: MediaStream): {
    connect(destination: object): unknown
    disconnect(): void
  }
}

/** A source that can close the audio nodes that it made. */
export interface ClosableAmplitude extends AmplitudeSource {
  close(): void
}

/** An amplitude source on a media stream (the microphone), through a new analyser. */
export function mediaStreamAmplitude(
  context: AnalyserContext,
  stream: MediaStream,
): ClosableAmplitude {
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  analyser.smoothingTimeConstant = 0.6
  const node = context.createMediaStreamSource(stream)
  node.connect(analyser)
  return { ...analyserAmplitude(analyser), close: () => node.disconnect() }
}
