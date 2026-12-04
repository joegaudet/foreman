import { describe, expect, it } from 'vitest'
import {
  RECORDED_AUDIO,
  RECORDED_PHRASE,
  RECORDED_TRANSCRIPTS,
  RecordedFetch,
} from '../../test-support/src/index.ts'
import type { Recording } from '../../test-support/src/index.ts'
import {
  VoiceHttpError,
  deepgramSynthesizer,
  deepgramTranscriber,
  elevenLabsSynthesizer,
  elevenLabsTranscriber,
  kokoroSynthesizer,
  openAISynthesizer,
  openAITranscriber,
  piperSynthesizer,
  whisperCppTranscriber,
} from '../src/index.ts'

/** RecordedFetch, and the raw bodies (FormData and Blob) that it cannot show. */
function recorded(...recordings: Recording[]) {
  const recorder = new RecordedFetch(recordings)
  const bodies: unknown[] = []
  const fetch: typeof globalThis.fetch = (input, init) => {
    bodies.push(init?.body)
    return recorder.fetch(input instanceof Request ? input.url : input, init)
  }
  return { fetch, requests: recorder.requests, bodies }
}

const audio = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' })
const json = (body: string): Recording => ({
  body,
  headers: { 'content-type': 'application/json' },
})
const mp3: Recording = { body: RECORDED_AUDIO, headers: { 'content-type': 'audio/mpeg' } }

const form = (body: unknown): FormData => {
  if (!(body instanceof FormData)) throw new Error('The body is not FormData')
  return body
}

describe('speech-to-text over HTTP', () => {
  it('OpenAI sends the audio as a form and gives the text', async () => {
    const { fetch, requests, bodies } = recorded(json(RECORDED_TRANSCRIPTS.openai))
    const stt = openAITranscriber({ apiKey: 'sk-test', fetch, language: 'en' })
    expect(await stt.transcribe(audio)).toBe(RECORDED_PHRASE)
    expect(requests[0]?.url).toBe('https://api.openai.com/v1/audio/transcriptions')
    expect(requests[0]?.method).toBe('POST')
    expect(requests[0]?.headers['authorization']).toBe('Bearer sk-test')
    const body = form(bodies[0])
    expect(body.get('model')).toBe('gpt-4o-mini-transcribe')
    expect(body.get('language')).toBe('en')
    expect(body.get('response_format')).toBe('json')
    expect(body.get('file')).toBeInstanceOf(Blob)
  })

  it('ElevenLabs uses xi-api-key and scribe', async () => {
    const { fetch, requests, bodies } = recorded(json(RECORDED_TRANSCRIPTS.elevenlabs))
    const stt = elevenLabsTranscriber({ apiKey: 'el-test', fetch })
    expect(await stt.transcribe(audio, { language: 'en' })).toBe(RECORDED_PHRASE)
    expect(requests[0]?.url).toBe('https://api.elevenlabs.io/v1/speech-to-text')
    expect(requests[0]?.headers['xi-api-key']).toBe('el-test')
    expect(form(bodies[0]).get('model_id')).toBe('scribe_v1')
    expect(form(bodies[0]).get('language_code')).toBe('en')
  })

  it('Deepgram sends the raw audio with its type and gives the first transcript', async () => {
    const { fetch, requests, bodies } = recorded(json(RECORDED_TRANSCRIPTS.deepgram))
    const stt = deepgramTranscriber({ apiKey: 'dg-test', fetch, language: 'en' })
    expect(await stt.transcribe(audio)).toBe(RECORDED_PHRASE)
    const url = new URL(requests[0]?.url ?? '')
    expect(url.origin + url.pathname).toBe('https://api.deepgram.com/v1/listen')
    expect(url.searchParams.get('model')).toBe('nova-3')
    expect(url.searchParams.get('smart_format')).toBe('true')
    expect(url.searchParams.get('language')).toBe('en')
    expect(requests[0]?.headers['authorization']).toBe('Token dg-test')
    expect(requests[0]?.headers['content-type']).toBe('audio/webm')
    expect(bodies[0]).toBe(audio)
  })

  it('whisper.cpp posts to /inference of the local server, with no key, and trims the text', async () => {
    const { fetch, requests, bodies } = recorded(json(RECORDED_TRANSCRIPTS.whisperCpp))
    const stt = whisperCppTranscriber({ baseUrl: 'http://localhost:8080/', fetch })
    expect(await stt.transcribe(audio)).toBe(RECORDED_PHRASE)
    expect(requests[0]?.url).toBe('http://localhost:8080/inference')
    expect(requests[0]?.headers['authorization']).toBeUndefined()
    expect(form(bodies[0]).get('response_format')).toBe('json')
  })

  it('gives a VoiceHttpError with the status and the body on an error answer', async () => {
    const { fetch } = recorded({ body: '{"error":{"message":"Bad key"}}', status: 401 })
    const error = await openAITranscriber({ apiKey: 'x', fetch })
      .transcribe(audio)
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(VoiceHttpError)
    expect((error as VoiceHttpError).status).toBe(401)
    expect((error as VoiceHttpError).message).toContain('Bad key')
  })

  it('gives the signal to fetch', async () => {
    const { fetch } = recorded(json(RECORDED_TRANSCRIPTS.openai))
    const controller = new AbortController()
    controller.abort()
    await expect(
      openAITranscriber({ apiKey: 'x', fetch }).transcribe(audio, { signal: controller.signal }),
    ).rejects.toThrow(/aborted/)
  })
})

describe('text-to-speech over HTTP', () => {
  it('OpenAI sends JSON and gives the audio', async () => {
    const { fetch, requests } = recorded(mp3)
    const tts = openAISynthesizer({ apiKey: 'sk-test', fetch })
    const blob = await tts.synthesize('Hello there', { voice: 'verse' })
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(RECORDED_AUDIO)
    expect(blob.type).toBe('audio/mpeg')
    expect(requests[0]?.url).toBe('https://api.openai.com/v1/audio/speech')
    expect(requests[0]?.headers['authorization']).toBe('Bearer sk-test')
    expect(requests[0]?.body).toEqual({
      model: 'gpt-4o-mini-tts',
      input: 'Hello there',
      voice: 'verse',
      response_format: 'mp3',
    })
  })

  it('ElevenLabs puts the voice in the path', async () => {
    const { fetch, requests } = recorded(mp3)
    const tts = elevenLabsSynthesizer({ apiKey: 'el-test', fetch, voice: 'voice-1' })
    await tts.synthesize('Hello')
    const url = new URL(requests[0]?.url ?? '')
    expect(url.pathname).toBe('/v1/text-to-speech/voice-1')
    expect(url.searchParams.get('output_format')).toBe('mp3_44100_128')
    expect(requests[0]?.headers['xi-api-key']).toBe('el-test')
    expect(requests[0]?.body).toEqual({ text: 'Hello', model_id: 'eleven_multilingual_v2' })
  })

  it('Deepgram puts the voice model in the query', async () => {
    const { fetch, requests } = recorded(mp3)
    await deepgramSynthesizer({ apiKey: 'dg', fetch }).synthesize('Hello', {
      voice: 'aura-2-orion-en',
    })
    const url = new URL(requests[0]?.url ?? '')
    expect(url.pathname).toBe('/v1/speak')
    expect(url.searchParams.get('model')).toBe('aura-2-orion-en')
    expect(requests[0]?.headers['authorization']).toBe('Token dg')
    expect(requests[0]?.body).toEqual({ text: 'Hello' })
  })

  it('Kokoro uses the OpenAI form on the local server, with no key', async () => {
    const { fetch, requests } = recorded(mp3)
    await kokoroSynthesizer({ fetch }).synthesize('Hello')
    expect(requests[0]?.url).toBe('http://localhost:8880/v1/audio/speech')
    expect(requests[0]?.headers['authorization']).toBeUndefined()
    expect(requests[0]?.body).toEqual({
      model: 'kokoro',
      input: 'Hello',
      voice: 'af_heart',
      response_format: 'mp3',
    })
  })

  it('Piper posts the text to the local server and gives WAV', async () => {
    const { fetch, requests } = recorded({ body: RECORDED_AUDIO })
    const blob = await piperSynthesizer({ fetch, voice: 'en_US-lessac-medium' }).synthesize('Hi')
    expect(blob.type).toBe('audio/wav')
    expect(requests[0]?.url).toBe('http://localhost:5000/')
    expect(requests[0]?.body).toEqual({ text: 'Hi', voice: 'en_US-lessac-medium' })
  })
})
