# 0036: The voice adapters

Status: accepted, 2026-12-04. Milestone M5. It adds to ADR 0005 and follows ADR 0018.

## Decision

- **Two levels.** `SpeechToText` and `TextToSpeech` are live: they open the microphone or
  play the output, and give an amplitude source. `Transcriber` and `Synthesizer` take or give
  a clip (`Blob`). `clipSpeechToText(microphone, transcriber)` and
  `clipTextToSpeech(synthesizer, player)` join them. So each cloud API and each local server
  is a short clip adapter, and the browser parts are written once.
- **Adapters.** Web Speech (`webSpeechRecognition`, `webSpeechSynthesis`). OpenAI, ElevenLabs
  and Deepgram, for speech to text and for text to speech. whisper.cpp (`POST /inference`),
  Kokoro (Kokoro-FastAPI, the OpenAI speech API) and Piper (`python -m piper.http_server`,
  `POST /` with JSON). `wasmTranscriber` is the in-browser WASM option: a loader hook gives the
  model; Foreman ships no WASM build and no weights.
- **Realtime.** `RealtimeVoice` connects a `RealtimeSession` that sends PCM16 and gives
  events: `speech-started`, `speech-stopped`, `transcript`, `audio`, `interrupted`,
  `response-done`, `error`, `close`. `openAIRealtime` and `geminiLive` use a WebSocket.
  WebRTC is not done.
- **Barge-in.** OpenAI: on `input_audio_buffer.speech_started` while an answer plays, the
  adapter sends `response.cancel` (only while the response is active) and
  `conversation.item.truncate` at the played milliseconds, and gives `interrupted`. Gemini
  Live: the server sends `serverContent.interrupted`, and the adapter gives `interrupted`.
  `VoiceSession` then clears the output and sends `bargeIn` to the machine. A button can also
  call `interrupt()`.
- **Injection.** Each network adapter takes an injected `fetch` or WebSocket factory, and each
  browser part takes its browser API (`getUserMedia`, `AudioContext`, `MediaRecorder`, the
  worklet, `SpeechRecognition`, `speechSynthesis`). The defaults use the browser. Tests use
  `RecordedFetch`, `FakeWebSocket` and fake Web Audio objects, with no network and no key.
- **Formats.** The cloud session had no network access to the API documents. The request and
  answer formats follow the documented formats as the agent knew them in 2026 (for OpenAI
  Realtime, the GA names, and the beta names of the audio events too). The recordings are
  written by hand. A live test script must check them (see "Changes to the plan").
- **Keys in the browser.** The realtime adapters put the key in the WebSocket subprotocol
  (OpenAI) or the query (Gemini), as the browser cannot set headers. The docs tell the host to
  give an ephemeral token from its server, not a real key.

## Consequences

`@foreman-ts/voice` has no third-party dependency other than Switchyard. A change of an API
format needs a new recording.
