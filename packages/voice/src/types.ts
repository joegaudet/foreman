// The adapter interfaces of @foreman-ts/voice (ADR 0005, ADR 0036).
import type { AmplitudeSource } from './amplitude'

/** The fetch that the network adapters use. The default is the global fetch (ADR 0018). */
export type Fetch = typeof globalThis.fetch

/** A part of the text of the speech. */
export interface Transcript {
  text: string
  /** False for a partial result, which a later result replaces. */
  final: boolean
  /**
   * True when a pause ended this text and the microphone stays open (`endOnSilence` of
   * `clipSpeechToText`). The voice session sends it to `onTranscript` and keeps listening.
   */
  utterance?: boolean
}

export interface ListenOptions {
  /** A BCP 47 language tag, such as `en` or `en-US`. */
  language?: string
  signal?: AbortSignal
}

/** One time that the microphone is open. */
export interface SpeechSession {
  /** Calls `listener` for each partial and final transcript. Gives a function that stops it. */
  onTranscript(listener: (transcript: Transcript) => void): () => void
  /** Closes the microphone and gives the final text. */
  stop(): Promise<string>
  /** Closes the microphone and gives no text. */
  cancel(): void
  /** The level of the microphone. */
  readonly amplitude: AmplitudeSource
}

/** Speech to text, live: it opens the microphone. */
export interface SpeechToText {
  listen(options?: ListenOptions): Promise<SpeechSession>
}

export interface SpeakOptions {
  /** The name of a voice of the adapter (the `voice` of a livery persona). */
  voice?: string
  signal?: AbortSignal
}

/** One time that the output plays. */
export interface Playback {
  /** Resolves when the output ends or stops. */
  readonly done: Promise<void>
  /** Stops the output at once. */
  stop(): void
  /** The level of the output. */
  readonly amplitude: AmplitudeSource
}

/** Text to speech, live: it plays the speech. */
export interface TextToSpeech {
  speak(text: string, options?: SpeakOptions): Promise<Playback>
}

/** Speech to text for a recorded clip: the cloud APIs and the local servers. */
export interface Transcriber {
  transcribe(audio: Blob, options?: ListenOptions): Promise<string>
}

/** Text to speech as a clip: the cloud APIs and the local servers. */
export interface Synthesizer {
  synthesize(text: string, options?: SpeakOptions): Promise<Blob>
}

/** A clip that the microphone records. */
export interface AudioRecording {
  /** Stops the recording and gives the clip. */
  stop(): Promise<Blob>
  cancel(): void
  readonly amplitude: AmplitudeSource
}

/** A microphone that records clips. `browserMicrophone` is the one of the browser. */
export interface Microphone {
  record(options?: { signal?: AbortSignal }): Promise<AudioRecording>
}

/** An output that plays clips. `browserPlayer` is the one of the browser. */
export interface AudioPlayer {
  play(audio: Blob, options?: { signal?: AbortSignal }): Promise<Playback>
}
