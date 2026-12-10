// The speech-to-text and text-to-speech adapters over HTTP: OpenAI, ElevenLabs and Deepgram
// in the cloud, and the whisper.cpp, Kokoro and Piper servers on the local machine. Each one
// takes an injected fetch (ADR 0018), so tests need no network and no key.
import type { Fetch, ListenOptions, SpeakOptions, Synthesizer, Transcriber } from './types'

/** An answer of a speech API with a status that is not 2xx. */
export class VoiceHttpError extends Error {
  override name = 'VoiceHttpError'
  constructor(
    readonly status: number,
    readonly body: string,
    readonly url: string,
  ) {
    super(`${url} answered ${status}: ${body.slice(0, 500)}`)
  }
}

interface Post {
  url: string
  headers: Record<string, string>
  body: BodyInit
  signal?: AbortSignal | undefined
}

async function post(fetch: Fetch, { url, headers, body, signal }: Post): Promise<Response> {
  const response = await fetch(url, { method: 'POST', headers, body, signal: signal ?? null })
  if (!response.ok) throw new VoiceHttpError(response.status, await response.text(), url)
  return response
}

async function readJson(response: Response): Promise<unknown> {
  return JSON.parse(await response.text())
}

async function readAudio(response: Response, type: string): Promise<Blob> {
  const blob = await response.blob()
  return new Blob([blob], { type: response.headers.get('content-type') ?? type })
}

/** A field of a JSON answer, or an error that names the path. */
function field(value: unknown, path: (string | number)[]): unknown {
  let current = value
  for (const key of path) {
    if (typeof current !== 'object' || current === null || !(key in current))
      throw new Error(`The answer has no ${path.join('.')}`)
    current = (current as Record<string | number, unknown>)[key]
  }
  return current
}

function text(value: unknown, path: (string | number)[]): string {
  const result = field(value, path)
  if (typeof result !== 'string') throw new Error(`${path.join('.')} is not text`)
  return result.trim()
}

const joinUrl = (base: string, path: string) => `${base.replace(/\/+$/, '')}${path}`

function fileName(audio: Blob): string {
  const extension = audio.type.split('/')[1]?.split(';')[0] ?? 'webm'
  return `speech.${extension}`
}

interface KeyOptions {
  apiKey: string
  fetch?: Fetch
  /** The root of the API, for a proxy. */
  baseUrl?: string
}

// ---- OpenAI ----

export interface OpenAITranscriberOptions extends KeyOptions {
  /** The default is `gpt-4o-mini-transcribe`. `whisper-1` also works. */
  model?: string
  language?: string
}

/** OpenAI `POST /v1/audio/transcriptions`. */
export function openAITranscriber(options: OpenAITranscriberOptions): Transcriber {
  const { apiKey, fetch = globalThis.fetch, model = 'gpt-4o-mini-transcribe' } = options
  const base = options.baseUrl ?? 'https://api.openai.com'
  return {
    async transcribe(audio, { language = options.language, signal }: ListenOptions = {}) {
      const body = new FormData()
      body.set('file', audio, fileName(audio))
      body.set('model', model)
      body.set('response_format', 'json')
      if (language) body.set('language', language)
      const response = await post(fetch, {
        url: joinUrl(base, '/v1/audio/transcriptions'),
        headers: { authorization: `Bearer ${apiKey}` },
        body,
        signal,
      })
      return text(await readJson(response), ['text'])
    },
  }
}

export interface OpenAISynthesizerOptions {
  /** Not needed by a local server with the same API (Kokoro). */
  apiKey?: string
  fetch?: Fetch
  baseUrl?: string
  /** The default is `gpt-4o-mini-tts`. */
  model?: string
  /** The default is `alloy`. */
  voice?: string
  /** The default is `mp3`. */
  format?: 'mp3' | 'opus' | 'aac' | 'flac' | 'wav' | 'pcm'
  /** How to speak, for the models that take it (`gpt-4o-mini-tts`). */
  instructions?: string
}

/** OpenAI `POST /v1/audio/speech`, and each server with the same API. */
export function openAISynthesizer(options: OpenAISynthesizerOptions = {}): Synthesizer {
  const { fetch = globalThis.fetch, model = 'gpt-4o-mini-tts', format = 'mp3' } = options
  const base = options.baseUrl ?? 'https://api.openai.com'
  return {
    async synthesize(input, { voice = options.voice ?? 'alloy', signal }: SpeakOptions = {}) {
      const response = await post(fetch, {
        url: joinUrl(base, '/v1/audio/speech'),
        headers: {
          'content-type': 'application/json',
          ...(options.apiKey && { authorization: `Bearer ${options.apiKey}` }),
        },
        body: JSON.stringify({
          model,
          input,
          voice,
          response_format: format,
          ...(options.instructions && { instructions: options.instructions }),
        }),
        signal,
      })
      return readAudio(response, format === 'mp3' ? 'audio/mpeg' : `audio/${format}`)
    },
  }
}

// ---- ElevenLabs ----

export interface ElevenLabsTranscriberOptions extends KeyOptions {
  /** The default is `scribe_v1`. */
  model?: string
  language?: string
}

/** ElevenLabs `POST /v1/speech-to-text`. */
export function elevenLabsTranscriber(options: ElevenLabsTranscriberOptions): Transcriber {
  const { apiKey, fetch = globalThis.fetch, model = 'scribe_v1' } = options
  const base = options.baseUrl ?? 'https://api.elevenlabs.io'
  return {
    async transcribe(audio, { language = options.language, signal }: ListenOptions = {}) {
      const body = new FormData()
      body.set('file', audio, fileName(audio))
      body.set('model_id', model)
      if (language) body.set('language_code', language)
      const response = await post(fetch, {
        url: joinUrl(base, '/v1/speech-to-text'),
        headers: { 'xi-api-key': apiKey },
        body,
        signal,
      })
      return text(await readJson(response), ['text'])
    },
  }
}

export interface ElevenLabsSynthesizerOptions extends KeyOptions {
  /** The id of the default voice. */
  voice: string
  /** The default is `eleven_multilingual_v2`. */
  model?: string
  /** The default is `mp3_44100_128`. */
  format?: string
}

/** ElevenLabs `POST /v1/text-to-speech/{voice_id}`. */
export function elevenLabsSynthesizer(options: ElevenLabsSynthesizerOptions): Synthesizer {
  const { apiKey, fetch = globalThis.fetch, model = 'eleven_multilingual_v2' } = options
  const base = options.baseUrl ?? 'https://api.elevenlabs.io'
  const format = options.format ?? 'mp3_44100_128'
  return {
    async synthesize(input, { voice = options.voice, signal }: SpeakOptions = {}) {
      const query = new URLSearchParams({ output_format: format })
      const response = await post(fetch, {
        url: joinUrl(base, `/v1/text-to-speech/${encodeURIComponent(voice)}?${query}`),
        headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({ text: input, model_id: model }),
        signal,
      })
      return readAudio(response, 'audio/mpeg')
    },
  }
}

// ---- Deepgram ----

export interface DeepgramTranscriberOptions extends KeyOptions {
  /** The default is `nova-3`. */
  model?: string
  language?: string
}

/** Deepgram `POST /v1/listen` with the audio as the body (pre-recorded audio). */
export function deepgramTranscriber(options: DeepgramTranscriberOptions): Transcriber {
  const { apiKey, fetch = globalThis.fetch, model = 'nova-3' } = options
  const base = options.baseUrl ?? 'https://api.deepgram.com'
  return {
    async transcribe(audio, { language = options.language, signal }: ListenOptions = {}) {
      const query = new URLSearchParams({ model, smart_format: 'true' })
      if (language) query.set('language', language)
      const response = await post(fetch, {
        url: joinUrl(base, `/v1/listen?${query}`),
        headers: {
          authorization: `Token ${apiKey}`,
          'content-type': audio.type || 'application/octet-stream',
        },
        body: audio,
        signal,
      })
      return text(await readJson(response), [
        'results',
        'channels',
        0,
        'alternatives',
        0,
        'transcript',
      ])
    },
  }
}

export interface DeepgramSynthesizerOptions extends KeyOptions {
  /** The default voice model is `aura-2-thalia-en`. */
  voice?: string
}

/** Deepgram `POST /v1/speak`. The voice is the model. */
export function deepgramSynthesizer(options: DeepgramSynthesizerOptions): Synthesizer {
  const { apiKey, fetch = globalThis.fetch } = options
  const base = options.baseUrl ?? 'https://api.deepgram.com'
  return {
    async synthesize(input, { voice = options.voice ?? 'aura-2-thalia-en', signal } = {}) {
      const response = await post(fetch, {
        url: joinUrl(base, `/v1/speak?${new URLSearchParams({ model: voice })}`),
        headers: { authorization: `Token ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ text: input }),
        signal,
      })
      return readAudio(response, 'audio/mpeg')
    },
  }
}

// ---- Local and open-weight servers ----

export interface LocalServerOptions {
  /** The root URL of the server. */
  baseUrl?: string
  fetch?: Fetch
}

/** The whisper.cpp server (`whisper-server`): `POST /inference`. The default is port 8080. */
export function whisperCppTranscriber(
  options: LocalServerOptions & { language?: string } = {},
): Transcriber {
  const { fetch = globalThis.fetch, baseUrl = 'http://localhost:8080' } = options
  return {
    async transcribe(audio, { language = options.language, signal }: ListenOptions = {}) {
      const body = new FormData()
      body.set('file', audio, fileName(audio))
      body.set('response_format', 'json')
      body.set('temperature', '0.0')
      if (language) body.set('language', language)
      const response = await post(fetch, {
        url: joinUrl(baseUrl, '/inference'),
        headers: {},
        body,
        signal,
      })
      return text(await readJson(response), ['text'])
    },
  }
}

/**
 * The Kokoro server (Kokoro-FastAPI), which has the OpenAI speech API. The default is port 8880
 * and the voice `af_heart`.
 */
export function kokoroSynthesizer(
  options: LocalServerOptions & { voice?: string; model?: string } = {},
): Synthesizer {
  return openAISynthesizer({
    baseUrl: options.baseUrl ?? 'http://localhost:8880',
    model: options.model ?? 'kokoro',
    voice: options.voice ?? 'af_heart',
    ...(options.fetch && { fetch: options.fetch }),
  })
}

/**
 * The Piper HTTP server (`python -m piper.http_server`): `POST /` with JSON, gives WAV. The
 * default is port 5000.
 */
export function piperSynthesizer(
  options: LocalServerOptions & { voice?: string; speakerId?: number } = {},
): Synthesizer {
  const { fetch = globalThis.fetch, baseUrl = 'http://localhost:5000' } = options
  return {
    async synthesize(input, { voice = options.voice, signal }: SpeakOptions = {}) {
      const response = await post(fetch, {
        url: joinUrl(baseUrl, '/'),
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: input,
          ...(voice && { voice }),
          ...(options.speakerId !== undefined && { speaker_id: options.speakerId }),
        }),
        signal,
      })
      const blob = await response.blob()
      return new Blob([blob], { type: 'audio/wav' })
    },
  }
}
