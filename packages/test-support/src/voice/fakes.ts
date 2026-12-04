// The voice fakes: an amplitude source, animation frames, speech to text, text to speech and a
// WebSocket. Tests use them in place of the microphone, the output and the network. They have
// the shapes of the interfaces of @foreman-ts/voice; this package does not depend on it.
import { RECORDED_WEB_SPEECH } from './recorded-transcripts'

/** An amplitude source with the level that the test sets. */
export class FakeAmplitudeSource {
  #level: number
  #script: number[] = []

  constructor(level = 0) {
    this.#level = level
  }

  /** Sets the level from now on. */
  set(level: number): void {
    this.#script = []
    this.#level = level
  }

  /** Gives these levels, one for each read; then the last one stays. */
  script(levels: readonly number[]): void {
    this.#script = [...levels]
  }

  level(): number {
    const next = this.#script.shift()
    if (next !== undefined) this.#level = next
    return this.#level
  }

  bands(count: number): number[] {
    const level = this.#level
    return Array.from({ length: count }, () => level)
  }

  waveform(count: number): number[] {
    const level = this.#level
    return Array.from({ length: count }, (_, i) => Math.sin((i / count) * Math.PI * 2) * level)
  }
}

/**
 * Animation frames that run only when the test calls `tick`. Give `frames` to the
 * SpeechIndicator in place of `requestAnimationFrame`.
 */
export class ManualFrames {
  #next = 1
  #waiting = new Map<number, (time: number) => void>()

  readonly request = (callback: (time: number) => void): number => {
    const id = this.#next++
    this.#waiting.set(id, callback)
    return id
  }

  readonly cancel = (id: number): void => {
    this.#waiting.delete(id)
  }

  /** The number of frames that wait. */
  get pending(): number {
    return this.#waiting.size
  }

  /** Runs each frame that waits now. A frame that a frame requests waits for the next tick. */
  tick(time = 16): void {
    const waiting = [...this.#waiting.values()]
    this.#waiting.clear()
    for (const callback of waiting) callback(time)
  }
}

interface Transcript {
  text: string
  final: boolean
}

export interface FakeSpeechToTextOptions {
  /** The transcripts that a session gives, in order. The default is the recorded phrase. */
  transcripts?: readonly Transcript[]
  /** The level of the microphone. */
  amplitude?: FakeAmplitudeSource
  /** When set, `listen` fails with this message. */
  error?: string
}

/** Speech to text with recorded transcripts. Each session gives them all when it opens. */
export class FakeSpeechToText {
  readonly amplitude: FakeAmplitudeSource
  /** The number of times that the microphone opened. */
  listens = 0
  /** The number of sessions that were cancelled. */
  cancels = 0
  #transcripts: readonly Transcript[]
  #error: string | undefined

  constructor(options: FakeSpeechToTextOptions = {}) {
    this.#transcripts =
      options.transcripts ??
      RECORDED_WEB_SPEECH.map(({ transcript, isFinal }) => ({ text: transcript, final: isFinal }))
    this.amplitude = options.amplitude ?? new FakeAmplitudeSource(0.6)
    this.#error = options.error
  }

  async listen() {
    if (this.#error !== undefined) throw new Error(this.#error)
    this.listens += 1
    const transcripts = this.#transcripts
    const listeners = new Set<(transcript: Transcript) => void>()
    let given = false
    const give = () => {
      if (given) return
      given = true
      for (const transcript of transcripts) for (const listener of listeners) listener(transcript)
    }
    const cancelled = () => (this.cancels += 1)
    return {
      amplitude: this.amplitude,
      onTranscript(listener: (transcript: Transcript) => void) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      async stop() {
        give()
        return transcripts.filter(t => t.final).at(-1)?.text ?? ''
      },
      cancel() {
        cancelled()
      },
    }
  }
}

export interface FakeTextToSpeechOptions {
  /** True (the default): each playback ends at once. False: it ends on `finish`. */
  autoFinish?: boolean
  amplitude?: FakeAmplitudeSource
}

/** Text to speech that records each text and plays nothing. */
export class FakeTextToSpeech {
  readonly amplitude: FakeAmplitudeSource
  /** Each text that the adapter got, with its voice. */
  readonly spoken: { text: string; voice: string | undefined }[] = []
  /** The number of playbacks that `stop` ended. */
  stopped = 0
  #autoFinish: boolean
  #ends: (() => void)[] = []

  constructor(options: FakeTextToSpeechOptions = {}) {
    this.#autoFinish = options.autoFinish ?? true
    this.amplitude = options.amplitude ?? new FakeAmplitudeSource(0.7)
  }

  async speak(text: string, options: { voice?: string } = {}) {
    this.spoken.push({ text, voice: options.voice })
    let end = () => {}
    const done = new Promise<void>(resolve => (end = resolve))
    if (this.#autoFinish) end()
    else this.#ends.push(end)
    return {
      done,
      amplitude: this.amplitude,
      stop: () => {
        this.stopped += 1
        end()
      },
    }
  }

  /** Ends each playback that plays now. */
  finish(): void {
    for (const end of this.#ends.splice(0)) end()
  }
}

type SocketListener = (event: { data?: unknown }) => void

/** A WebSocket that the test opens, and that receives what the test gives. */
export class FakeWebSocket {
  /** The text messages that the code sent, in order. */
  readonly sent: string[] = []
  /** The binary messages (for example PCM16 audio) that the code sent, in order. */
  readonly binary: (ArrayBuffer | ArrayBufferView<ArrayBuffer>)[] = []
  readyState = 0
  #listeners = new Map<string, Set<SocketListener>>()

  constructor(
    readonly url: string,
    readonly protocols: string[] | undefined,
  ) {}

  /** A factory for the adapters, and the sockets that it made. */
  static sockets() {
    const all: FakeWebSocket[] = []
    return {
      all,
      get last(): FakeWebSocket | undefined {
        return all.at(-1)
      },
      factory: (url: string, protocols?: string[]) => {
        const socket = new FakeWebSocket(url, protocols)
        all.push(socket)
        return socket
      },
    }
  }

  addEventListener(type: 'open' | 'close' | 'error' | 'message', listener: SocketListener): void {
    const set = this.#listeners.get(type) ?? new Set()
    set.add(listener)
    this.#listeners.set(type, set)
  }

  send(data: string | ArrayBuffer | ArrayBufferView<ArrayBuffer>): void {
    if (this.readyState !== 1) throw new Error('FakeWebSocket: the socket is not open')
    if (typeof data === 'string') this.sent.push(data)
    else this.binary.push(data)
  }

  close(): void {
    if (this.readyState === 3) return
    this.readyState = 3
    this.#emit('close', {})
  }

  /** The sent messages, parsed as JSON. */
  sentJson(): unknown[] {
    return this.sent.map(data => JSON.parse(data))
  }

  /** The server accepts the connection. */
  open(): void {
    this.readyState = 1
    this.#emit('open', {})
  }

  /** The server sends a message: text and bytes as they are, other values as JSON. */
  receive(message: unknown): void {
    const raw =
      typeof message === 'string' || message instanceof ArrayBuffer || message instanceof Blob
    this.#emit('message', { data: raw ? message : JSON.stringify(message) })
  }

  /** The connection fails. */
  fail(): void {
    this.#emit('error', {})
    this.close()
  }

  #emit(type: string, event: { data?: unknown }) {
    for (const listener of this.#listeners.get(type) ?? []) listener(event)
  }
}

/** The microphone of the duplex mode. The test says what it hears with `say`. */
export class FakePcmMicrophone {
  readonly amplitude: FakeAmplitudeSource
  /** The sample rate that the session asked for, or null. */
  sampleRate: number | null = null
  stopped = false
  #onChunk: ((pcm: Int16Array) => void) | null = null

  constructor(amplitude = new FakeAmplitudeSource(0.5)) {
    this.amplitude = amplitude
  }

  async start(sampleRate: number, onChunk: (pcm: Int16Array) => void) {
    this.sampleRate = sampleRate
    this.stopped = false
    this.#onChunk = onChunk
    return {
      amplitude: this.amplitude,
      stop: () => {
        this.stopped = true
        this.#onChunk = null
      },
    }
  }

  /** The microphone hears these samples. */
  say(pcm: Int16Array): void {
    this.#onChunk?.(pcm)
  }
}

/** The output of the duplex mode. It plays nothing; the test ends the output with `drain`. */
export class FakePcmPlayer {
  readonly amplitude: FakeAmplitudeSource
  /** The chunks that wait. */
  readonly queued: Int16Array[] = []
  /** The number of times that the output was cleared (barge-in). */
  clears = 0
  /** The value of `playedMs` while chunks wait. */
  played = 0
  #idle = new Set<() => void>()

  constructor(amplitude = new FakeAmplitudeSource(0.8)) {
    this.amplitude = amplitude
  }

  get playing(): boolean {
    return this.queued.length > 0
  }

  enqueue(pcm: Int16Array, _sampleRate: number): void {
    this.queued.push(pcm)
  }

  clear(): void {
    this.clears += 1
    this.queued.length = 0
  }

  playedMs(): number {
    return this.playing ? this.played : 0
  }

  onIdle(listener: () => void): () => void {
    this.#idle.add(listener)
    return () => this.#idle.delete(listener)
  }

  /** The output plays each chunk that waits, to the end. */
  drain(): void {
    this.queued.length = 0
    for (const listener of [...this.#idle]) listener()
  }

  close(): void {
    this.clear()
  }
}

type MediaQueryListener = (event: { matches: boolean }) => void

/**
 * A media query (for example `prefers-reduced-motion: reduce`) that the test changes with
 * `set`. Give `matchMedia` to a component in place of `window.matchMedia`. Each query gives
 * this one list.
 */
export class FakeMediaQuery {
  /** The queries that the code asked for. */
  readonly queries: string[] = []
  #listeners = new Set<MediaQueryListener>()

  constructor(public matches = false) {}

  readonly matchMedia = (query: string): FakeMediaQuery => {
    this.queries.push(query)
    return this
  }

  addEventListener(_type: 'change', listener: MediaQueryListener): void {
    this.#listeners.add(listener)
  }

  removeEventListener(_type: 'change', listener: MediaQueryListener): void {
    this.#listeners.delete(listener)
  }

  /** The number of listeners that wait for a change. */
  get listeners(): number {
    return this.#listeners.size
  }

  /** The user changes the setting: each listener gets a `change` event. */
  set(matches: boolean): void {
    this.matches = matches
    for (const listener of [...this.#listeners]) listener({ matches })
  }
}

class FakeMediaTrack {
  readonly kind = 'audio'
  stopped = false
  stop(): void {
    this.stopped = true
  }
}

/** A media stream (the microphone, or the remote audio of a call) with one audio track. */
export class FakeMediaStream {
  readonly #tracks = [new FakeMediaTrack()]

  getTracks() {
    return this.#tracks
  }

  /** True when each track stopped. */
  get stopped(): boolean {
    return this.#tracks.every(track => track.stopped)
  }
}

type ChannelListener = (event: { data?: unknown }) => void

/** A WebRTC data channel that the test opens, and that receives what the test gives. */
export class FakeDataChannel {
  readyState: 'connecting' | 'open' | 'closed' = 'connecting'
  /** The messages that the code sent, in order. */
  readonly sent: string[] = []
  #listeners = new Map<string, Set<ChannelListener>>()

  constructor(readonly label: string) {}

  addEventListener(type: 'open' | 'close' | 'message', listener: ChannelListener): void {
    const set = this.#listeners.get(type) ?? new Set()
    set.add(listener)
    this.#listeners.set(type, set)
  }

  send(data: string): void {
    if (this.readyState !== 'open') throw new Error('FakeDataChannel: the channel is not open')
    this.sent.push(data)
  }

  close(): void {
    if (this.readyState === 'closed') return
    this.readyState = 'closed'
    this.#emit('close', {})
  }

  /** The sent messages, parsed as JSON. */
  sentJson(): unknown[] {
    return this.sent.map(data => JSON.parse(data))
  }

  /** The channel opens. */
  open(): void {
    this.readyState = 'open'
    this.#emit('open', {})
  }

  /** The server sends a message: a string as it is, other values as JSON. */
  receive(message: unknown): void {
    this.#emit('message', { data: typeof message === 'string' ? message : JSON.stringify(message) })
  }

  #emit(type: string, event: { data?: unknown }) {
    for (const listener of [...(this.#listeners.get(type) ?? [])]) listener(event)
  }
}

/** A media stream, as a peer connection gives it in a `track` event. */
interface StreamLike {
  getTracks(): { stop(): void }[]
}

/** The SDP offer of each FakePeerConnection. */
export const FAKE_OFFER_SDP = 'v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\ns=fake offer\r\n'

/**
 * A WebRTC peer connection that records each call, in order. The test sends the remote audio
 * track with `remoteTrack`. It does no network.
 */
export class FakePeerConnection {
  /** The calls, in order: `addTrack`, `createDataChannel <label>`, `createOffer`, … */
  readonly calls: string[] = []
  /** The tracks that the code added. */
  readonly tracks: unknown[] = []
  readonly offerSdp = FAKE_OFFER_SDP
  channel: FakeDataChannel | null = null
  remoteDescription: { type: string; sdp?: string } | null = null
  closed = false
  #trackListeners = new Set<(event: { streams: readonly StreamLike[] }) => void>()
  #answered: (() => void) | null = null
  #answer = new Promise<void>(resolve => (this.#answered = resolve))

  /** A factory for the adapters, the connections that it made, and a wait for the next one. */
  static connections() {
    const all: FakePeerConnection[] = []
    const waiting: ((connection: FakePeerConnection) => void)[] = []
    return {
      all,
      get last(): FakePeerConnection | undefined {
        return all.at(-1)
      },
      /** Resolves with the next connection that the code makes, or the last one if it waits. */
      next(): Promise<FakePeerConnection> {
        const last = all.at(-1)
        if (last && last.calls.length === 0) return Promise.resolve(last)
        return new Promise(resolve => waiting.push(resolve))
      },
      factory: (): FakePeerConnection => {
        const connection = new FakePeerConnection()
        all.push(connection)
        for (const resolve of waiting.splice(0)) resolve(connection)
        return connection
      },
    }
  }

  addTrack(track: unknown): void {
    this.calls.push('addTrack')
    this.tracks.push(track)
  }

  createDataChannel(label: string): FakeDataChannel {
    this.calls.push(`createDataChannel ${label}`)
    this.channel = new FakeDataChannel(label)
    return this.channel
  }

  async createOffer(): Promise<{ type: 'offer'; sdp: string }> {
    this.calls.push('createOffer')
    return { type: 'offer', sdp: this.offerSdp }
  }

  async setLocalDescription(description: { type: string }): Promise<void> {
    this.calls.push(`setLocalDescription ${description.type}`)
  }

  async setRemoteDescription(description: { type: string; sdp?: string }): Promise<void> {
    this.calls.push(`setRemoteDescription ${description.type}`)
    this.remoteDescription = description
    this.#answered?.()
  }

  /** Resolves when the code sets the answer of the server. */
  answered(): Promise<void> {
    return this.#answer
  }

  addEventListener(
    _type: 'track',
    listener: (event: { streams: readonly StreamLike[] }) => void,
  ): void {
    this.#trackListeners.add(listener)
  }

  /** The server sends its audio track, in this stream. */
  remoteTrack(stream: StreamLike): void {
    for (const listener of [...this.#trackListeners]) listener({ streams: [stream] })
  }

  close(): void {
    this.closed = true
    this.channel?.close()
  }
}
