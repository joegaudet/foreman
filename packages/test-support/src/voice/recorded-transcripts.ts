// Recorded transcripts: the bodies of the speech-to-text APIs for one short phrase, and the
// text that each adapter must give. They follow the documented formats of the APIs. They do
// not come from live accounts (as the provider recordings, ADR 0018).

/** The phrase of each recording. */
export const RECORDED_PHRASE = 'Book a table for two at seven.'

/** The answer bodies of the batch speech-to-text APIs, as JSON text. */
export const RECORDED_TRANSCRIPTS = {
  /** OpenAI `POST /v1/audio/transcriptions`, `response_format: json`. */
  openai: JSON.stringify({ text: RECORDED_PHRASE }),
  /** ElevenLabs `POST /v1/speech-to-text`. */
  elevenlabs: JSON.stringify({
    language_code: 'en',
    language_probability: 0.98,
    text: RECORDED_PHRASE,
    words: [
      { text: 'Book', start: 0.1, end: 0.3, type: 'word' },
      { text: ' ', start: 0.3, end: 0.32, type: 'spacing' },
    ],
  }),
  /** Deepgram `POST /v1/listen` (pre-recorded audio). */
  deepgram: JSON.stringify({
    metadata: { request_id: 'rec-1', duration: 1.9, channels: 1 },
    results: {
      channels: [{ alternatives: [{ transcript: RECORDED_PHRASE, confidence: 0.99, words: [] }] }],
    },
  }),
  /** whisper.cpp server `POST /inference`, `response_format: json`. */
  whisperCpp: JSON.stringify({ text: ` ${RECORDED_PHRASE}\n` }),
} as const

/**
 * The messages of a Deepgram live stream (`/v1/listen` over WebSocket), in order: two partial
 * results, then the final result.
 */
export const RECORDED_DEEPGRAM_STREAM: readonly string[] = [
  { transcript: 'Book a', is_final: false, speech_final: false },
  { transcript: 'Book a table for two', is_final: false, speech_final: false },
  { transcript: RECORDED_PHRASE, is_final: true, speech_final: true },
].map(({ transcript, is_final, speech_final }) =>
  JSON.stringify({
    type: 'Results',
    is_final,
    speech_final,
    channel: { alternatives: [{ transcript, confidence: 0.98 }] },
  }),
)

/**
 * The results of the Web Speech API for the phrase, in order: two partial results and one
 * final result.
 */
export const RECORDED_WEB_SPEECH: readonly { transcript: string; isFinal: boolean }[] = [
  { transcript: 'Book a', isFinal: false },
  { transcript: 'Book a table for two', isFinal: false },
  { transcript: RECORDED_PHRASE, isFinal: true },
]

/** A short MP3 header, for the answers of the text-to-speech APIs. Only the bytes matter. */
export const RECORDED_AUDIO = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00])
